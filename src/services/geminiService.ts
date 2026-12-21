import {
  CodeExam,
  ExamAnswerKey,
  ExamMetadata,
  ExamPackage,
  PartType,
  Question,
  normalizeCognitiveLevel,
  scaleScoresToQuarters,
} from '../types';
import { PromptEngine } from './promptEngine';
import { ShuffleEngine } from './shuffleEngine';
import { ValidationEngine, cleanQuestionText } from './validationEngine';
import { StorageEngine } from './storageEngine';
import { callGeminiApi, formatModelDisplayName, normalizeSelectedModel } from './geminiClient';
import { safeJsonParse } from './jsonRepair';
import { LatexPostProcessingValidator } from './latexValidator';

const PART_PRIORITY: Record<PartType, number> = {
  PART4: 0,
  PART2: 1,
  PART3: 2,
  PART1: 3,
};

const MAX_AUTO_DEDUP_REPLACEMENTS = 5;
const MAX_DISTINCT_AI_SETS = 4;

/**
 * Chuẩn hóa chuỗi câu hỏi toán thành mảng từ khóa để đo độ tương đồng nội dung & khuôn mẫu
 */
function tokenizeMathQuestion(text: string, stripNumbersAndVars: boolean): string[] {
  if (!text) return [];
  let s = text.toLowerCase();

  // Loại bỏ các lệnh LaTeX phổ biến nhưng giữ lại chữ tiếng Việt & biểu thức
  s = s
    .replace(/\\(?:text|textbf|textit|mathrm|mathbb|mathcal|frac|sqrt|cdot|times|div|pm|le|ge|ne|neq|approx|equiv|sim|widehat|overline|overparen|Delta|triangle|angle|circ|vdots|not|in|notin|subset|cup|cap|mid|left|right|begin\{cases\}|end\{cases\})/g, ' ')
    .replace(/[{}$\\_^]/g, ' ');

  if (stripNumbersAndVars) {
    // Loại bỏ số và tên biến/tên điểm 1 ký tự Latin để phát hiện cả bài "đổi mỗi số liệu / đổi mỗi tên điểm"
    s = s
      .replace(/\b\d+(?:[.,]\d+)?\b/g, ' ')
      .replace(/\b[a-z]\b/g, ' ');
  }

  s = s.replace(/[^a-z0-9àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ\s]/g, ' ');

  const stopWords = new Set([
    'câu', 'bài', 'cho', 'biết', 'tính', 'tìm', 'hãy', 'xét', 'của', 'các', 'một',
    'và', 'là', 'có', 'được', 'trong', 'sau', 'đây', 'nào', 'dưới', 'trên', 'theo',
    'với', 'khi', 'thì', 'để', 'bằng', 'hỏi', 'rằng', 'như', 'sau', 'những',
  ]);

  return s
    .split(/\s+/)
    .map((w) => w.trim())
    .filter((w) => w.length > 0 && (!stripNumbersAndVars || !stopWords.has(w)));
}

function jaccardSimilarity(tokensA: string[], tokensB: string[]): number {
  if (tokensA.length === 0 || tokensB.length === 0) return 0;
  const setA = new Set(tokensA);
  const setB = new Set(tokensB);
  let intersection = 0;
  for (const t of setA) {
    if (setB.has(t)) intersection++;
  }
  const union = setA.size + setB.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

function bigramDiceSimilarity(tokensA: string[], tokensB: string[]): number {
  if (tokensA.length < 2 || tokensB.length < 2) return 0;
  const bigramsA = new Set<string>();
  for (let i = 0; i < tokensA.length - 1; i++) {
    bigramsA.add(`${tokensA[i]}_${tokensA[i + 1]}`);
  }
  const bigramsB = new Set<string>();
  for (let i = 0; i < tokensB.length - 1; i++) {
    bigramsB.add(`${tokensB[i]}_${tokensB[i + 1]}`);
  }
  let intersection = 0;
  for (const bg of bigramsA) {
    if (bigramsB.has(bg)) intersection++;
  }
  const denom = bigramsA.size + bigramsB.size;
  return denom === 0 ? 0 : (2 * intersection) / denom;
}

function extractQuestionSignature(q: Question): string {
  const stem = (q.content || '').trim();
  if (q.partType === 'PART2' && Array.isArray(q.trueFalseStatements) && q.trueFalseStatements.length > 0) {
    const stmts = q.trueFalseStatements.map((s) => s.content || '').join(' ');
    return `${stem} ${stmts}`.trim();
  }
  return stem;
}

function computeQuestionSimilarity(textA: string, textB: string): {
  structural: number;
  raw: number;
  structuralTokenCount: number;
} {
  const rawA = tokenizeMathQuestion(textA, false);
  const rawB = tokenizeMathQuestion(textB, false);
  const rawScore = 0.55 * jaccardSimilarity(rawA, rawB) + 0.45 * bigramDiceSimilarity(rawA, rawB);

  const structA = tokenizeMathQuestion(textA, true);
  const structB = tokenizeMathQuestion(textB, true);
  const structuralScore =
    0.5 * jaccardSimilarity(structA, structB) + 0.5 * bigramDiceSimilarity(structA, structB);

  return {
    structural: structuralScore,
    raw: rawScore,
    structuralTokenCount: Math.min(structA.length, structB.length),
  };
}

function isNearDuplicateQuestion(textA: string, textB: string): boolean {
  const sim = computeQuestionSimilarity(textA, textB);
  if (sim.raw >= 0.78) return true;
  // Với câu có đủ ngữ cảnh/cấu trúc (>= 6 từ khóa nội dung), phát hiện cả trường hợp chỉ đổi số liệu/tên điểm
  if (sim.structuralTokenCount >= 6 && sim.structural >= 0.66) return true;
  return false;
}

function formatAvoidFingerprint(q: { partType?: PartType; content?: string }): string {
  const tag =
    q.partType === 'PART4'
      ? '[Tự luận]'
      : q.partType === 'PART2'
      ? '[Đúng/Sai]'
      : q.partType === 'PART3'
      ? '[TLN]'
      : '[TN]';
  const clean = (q.content || '').replace(/\s+/g, ' ').trim().slice(0, 145);
  return `${tag} ${clean}`;
}

export class GeminiService {
  /**
   * Thu thập danh sách câu hỏi từ các đề đã sinh trước đó + ngân hàng câu hỏi (ưu tiên cùng khối, cùng bài/chương)
   */
  private static collectExistingQuestionContext(metadata: ExamMetadata): {
    avoidPromptList: string[];
    priorCorpus: string[];
  } {
    const selectedLessonSet = new Set(metadata.subjectConfig?.selectedKnttLessonIds || []);
    const targetChapterNorm = (metadata.chapterTitle || '').trim().toLowerCase();

    interface CandidateEntry {
      partType: PartType;
      fingerprint: string;
      fullText: string;
      relevance: number;
      recencyIndex: number;
    }

    const candidates: CandidateEntry[] = [];
    const seenNormalized = new Set<string>();

    const addCandidate = (
      partType: PartType,
      content: string,
      fullText: string,
      relevance: number,
      recencyIndex: number
    ) => {
      const cleanContent = content.replace(/\s+/g, ' ').trim();
      if (!cleanContent || cleanContent.length < 8) return;
      const dedupKey = cleanContent.toLowerCase().slice(0, 90);
      if (seenNormalized.has(dedupKey)) return;
      seenNormalized.add(dedupKey);
      candidates.push({
        partType,
        fingerprint: formatAvoidFingerprint({ partType, content: cleanContent }),
        fullText: fullText.replace(/\s+/g, ' ').trim(),
        relevance,
        recencyIndex,
      });
    };

    try {
      const history = StorageEngine.getExamHistory();
      const sameGradeExams = history.filter((p) => p.metadata?.grade === metadata.grade);

      const scoredExams = sameGradeExams
        .map((pkg, idx) => {
          let relevance = 1;
          const pkgLessons = pkg.metadata?.subjectConfig?.selectedKnttLessonIds || [];
          const hasLessonOverlap =
            selectedLessonSet.size > 0 && pkgLessons.some((id) => selectedLessonSet.has(id));
          if (hasLessonOverlap) relevance += 10;

          const pkgChapter = (pkg.metadata?.chapterTitle || '').trim().toLowerCase();
          if (
            targetChapterNorm &&
            pkgChapter &&
            (pkgChapter.includes(targetChapterNorm) || targetChapterNorm.includes(pkgChapter))
          ) {
            relevance += 5;
          }
          return { pkg, relevance, idx };
        })
        .sort((a, b) => b.relevance - a.relevance || a.idx - b.idx)
        .slice(0, 8);

      for (const { pkg, relevance, idx } of scoredExams) {
        const examCodes = pkg.exams || [];
        // Lấy câu hỏi từ mọi mã đề (quan trọng với chế độ sinh mã đề độc lập)
        for (const codeExam of examCodes) {
          for (const q of codeExam.questions || []) {
            if (q.content) {
              addCandidate(
                q.partType,
                q.content,
                extractQuestionSignature(q),
                relevance,
                idx
              );
            }
          }
        }
      }
    } catch {}

    try {
      const bank = StorageEngine.getQuestionBank();
      const sameGradeBank = bank.filter((item) => item.grade === metadata.grade);
      for (let i = 0; i < Math.min(sameGradeBank.length, 60); i++) {
        const item = sameGradeBank[i];
        let relevance = 2;
        const itemChapter = (item.chapter || item.topic || '').trim().toLowerCase();
        if (
          targetChapterNorm &&
          itemChapter &&
          (itemChapter.includes(targetChapterNorm) || targetChapterNorm.includes(itemChapter))
        ) {
          relevance += 6;
        }
        addCandidate(
          item.partType,
          item.content || '',
          extractQuestionSignature(item),
          relevance,
          20 + i
        );
      }
    } catch {}

    // Ưu tiên: cùng bài/chương -> Phần IV (Tự luận) -> Phần II (Đ/S) -> Phần III (TLN) -> Phần I (TN) -> gần nhất
    candidates.sort((a, b) => {
      if (b.relevance !== a.relevance) return b.relevance - a.relevance;
      const partDiff = (PART_PRIORITY[a.partType] ?? 3) - (PART_PRIORITY[b.partType] ?? 3);
      if (partDiff !== 0) return partDiff;
      return a.recencyIndex - b.recencyIndex;
    });

    return {
      avoidPromptList: candidates.slice(0, 60).map((c) => c.fingerprint),
      priorCorpus: candidates.slice(0, 260).map((c) => c.fullText),
    };
  }

  /**
   * Hậu kiểm trùng lặp: phát hiện câu hỏi giống đề cũ hoặc trùng lặp nội bộ trong cùng đề và tự động biên soạn lại
   */
  private static async deduplicateGeneratedQuestions(params: {
    questions: Question[];
    priorCorpus: string[];
    metadata: ExamMetadata;
    onProgress?: (message: string) => void;
    labelPrefix?: string;
  }): Promise<Question[]> {
    const { questions, priorCorpus, metadata, onProgress, labelPrefix = '' } = params;
    if (questions.length === 0) return questions;

    interface FlaggedItem {
      index: number;
      matchedText: string;
      reason: 'history' | 'intra';
    }

    const flagged: FlaggedItem[] = [];
    const acceptedIntraTexts: string[] = [];

    for (let i = 0; i < questions.length; i++) {
      const q = questions[i];
      const sig = extractQuestionSignature(q);
      if (!sig || sig.length < 10) {
        acceptedIntraTexts.push(sig);
        continue;
      }

      // 1. Kiểm tra trùng với lịch sử / mã đề trước
      const matchedHistory = priorCorpus.find((oldText) => isNearDuplicateQuestion(sig, oldText));
      if (matchedHistory) {
        flagged.push({ index: i, matchedText: matchedHistory, reason: 'history' });
        continue;
      }

      // 2. Kiểm tra trùng lặp giữa các câu trong chính đề đang sinh
      const matchedIntra = acceptedIntraTexts.find(
        (otherText) => otherText && isNearDuplicateQuestion(sig, otherText)
      );
      if (matchedIntra) {
        flagged.push({ index: i, matchedText: matchedIntra, reason: 'intra' });
        continue;
      }

      acceptedIntraTexts.push(sig);
    }

    if (flagged.length === 0) {
      return questions;
    }

    // Ưu tiên thay thế Phần IV, Phần II, Phần III trước Phần I và giới hạn tối đa để giữ tốc độ tối ưu
    flagged.sort((a, b) => {
      const pa = PART_PRIORITY[questions[a.index].partType] ?? 3;
      const pb = PART_PRIORITY[questions[b.index].partType] ?? 3;
      return pa - pb;
    });

    const toReplace = flagged.slice(0, MAX_AUTO_DEDUP_REPLACEMENTS);
    if (onProgress) {
      onProgress(
        `${labelPrefix}Phát hiện ${toReplace.length} câu có nội dung gần giống đề trước — đang tự động biên soạn câu mới hoàn toàn...`
      );
    }

    const updated = [...questions];

    // Xử lý theo từng lô nhỏ 2 câu song song để nhanh và ổn định
    for (let start = 0; start < toReplace.length; start += 2) {
      const batch = toReplace.slice(start, start + 2);
      const results = await Promise.allSettled(
        batch.map(async (item) => {
          const orig = updated[item.index];
          const extraAvoid = [
            item.matchedText,
            ...priorCorpus.slice(0, 6),
          ];
          const promptDirective =
            item.reason === 'history'
              ? 'CÂU NÀY BỊ TRÙNG HOẶC QUÁ GIỐNG KHUÔN MẪU ĐỀ ĐÃ SINH TRƯỚC ĐÓ. BẮT BUỘC sáng tác một câu hỏi HOÀN TOÀN MỚI (đổi hẳn dạng bài/cách hỏi, đổi hoàn toàn ngữ cảnh thực tế, tên điểm hình học, biến số và bộ số liệu). Giữ chính xác mức độ nhận thức, số ý và điểm số của câu gốc.'
              : 'CÂU NÀY BỊ TRÙNG Ý TƯỞNG VỚI MỘT CÂU KHÁC TRONG CÙNG ĐỀ. BẮT BUỘC sáng tác câu hỏi mới khai thác khía cạnh kiến thức khác, ngữ cảnh và số liệu hoàn toàn khác. Giữ chính xác mức độ nhận thức, số ý và điểm số.';

          const regenerated = await this.regenerateSingleQuestion({
            originalQuestion: orig,
            metadata,
            teacherPrompt: promptDirective,
            existingQuestions: updated,
            extraAvoidTexts: extraAvoid,
          });

          // Khóa chặt điểm số, mức độ nhận thức, số thứ tự và tổng điểm rubric của câu gốc
          const lockedQuestion: Question = {
            ...regenerated,
            id: orig.id,
            baseQuestionId: orig.baseQuestionId || orig.id,
            partType: orig.partType,
            partTitle: orig.partTitle,
            number: orig.number,
            cognitiveLevel: orig.cognitiveLevel,
            points: orig.points,
          };

          if (lockedQuestion.partType === 'PART4' && Array.isArray(lockedQuestion.rubric) && lockedQuestion.rubric.length > 0) {
            const targetPts = lockedQuestion.points;
            const rubricSum = lockedQuestion.rubric.reduce((s, r) => s + (Number(r.points) || 0), 0);
            if (Math.abs(rubricSum - targetPts) > 0.01) {
              const rescaled = scaleScoresToQuarters(
                lockedQuestion.rubric.map((r) => Number(r.points) || 0.25),
                targetPts
              );
              lockedQuestion.rubric = lockedQuestion.rubric.map((r, rIdx) => ({
                ...r,
                points: rescaled[rIdx] ?? r.points,
              }));
            }
          }

          return { index: item.index, question: lockedQuestion };
        })
      );

      for (const res of results) {
        if (res.status === 'fulfilled') {
          updated[res.value.index] = res.value.question;
        }
      }
    }

    return updated;
  }

  /**
   * Gọi backend API hoặc Client SDK để sinh 1 bộ câu hỏi + ma trận + bảng đặc tả độc lập
   */
  private static async generateSingleValidatedSet(params: {
    metadata: ExamMetadata;
    avoidPromptList: string[];
    priorCorpus: string[];
    variantLabel?: string;
    onProgress?: (message: string) => void;
    labelPrefix?: string;
  }) {
    const {
      metadata,
      avoidPromptList,
      priorCorpus,
      variantLabel,
      onProgress,
      labelPrefix = '',
    } = params;

    const systemInstruction = PromptEngine.getSystemInstruction();
    const prompt = PromptEngine.buildGenerationPrompt(metadata, avoidPromptList, variantLabel);
    const settings = StorageEngine.getSettings();
    const customApiKey = settings.customApiKey?.trim() || '';
    const selectedModel = normalizeSelectedModel(settings.selectedModel);
    const reasoningLevel = settings.reasoningLevel || 'XHIGH';

    if (onProgress) {
      onProgress(
        `${labelPrefix}Đang gửi yêu cầu tới ${formatModelDisplayName(selectedModel)} (Mức suy luận: ${reasoningLevel})...`
      );
    }

    const combinedImages = [
      ...(metadata.referenceImages || []),
      ...(metadata.customMatrixImages || []),
      ...(metadata.customSpecImages || []),
    ];

    const rawText = await callGeminiApi({
      prompt,
      systemInstruction,
      responseMimeType: 'application/json',
      customApiKey,
      model: selectedModel,
      reasoningLevel,
      images: combinedImages,
      onStatusUpdate: onProgress
        ? (msg) => onProgress(`${labelPrefix}${msg}`)
        : undefined,
    });

    if (!rawText) {
      throw new Error('Gemini API không phản hồi dữ liệu.');
    }

    if (onProgress) {
      onProgress(`${labelPrefix}Đang thẩm định cấu trúc ma trận, điểm số và chống trùng lặp câu hỏi...`);
    }

    const validationResult = ValidationEngine.validateAndRepair(rawText, metadata);

    if (!validationResult.isValid) {
      throw new Error(`Dữ liệu từ AI chưa chuẩn hóa: ${validationResult.errors.join('; ')}`);
    }

    const dedupedQuestions = await this.deduplicateGeneratedQuestions({
      questions: validationResult.questions,
      priorCorpus,
      metadata,
      onProgress,
      labelPrefix,
    });

    return {
      matrix: validationResult.matrix,
      specification: validationResult.specification,
      questions: dedupedQuestions,
    };
  }

  /**
   * Gọi backend API hoặc Client SDK để sinh Đề kiểm tra, Ma trận, Bảng đặc tả và Đáp án
   */
  static async generateExamPackage(
    metadata: ExamMetadata,
    onProgress?: (message: string) => void
  ): Promise<ExamPackage> {
    if (onProgress) onProgress('Đang chuẩn bị cấu trúc Công văn 7991/BGDĐT và quét lịch sử chống trùng câu hỏi...');

    // Chuẩn hóa metadata luôn là Môn Toán & SGK Kết nối tri thức với cuộc sống
    const normalizedGrade = ['Khối 6', 'Khối 7', 'Khối 8', 'Khối 9'].includes(metadata.grade)
      ? metadata.grade
      : 'Khối 6';
    const codeCount = Math.max(1, metadata.codeCount || 1);
    const multiCodeMode: 'shuffle' | 'distinct' =
      codeCount > 1 && metadata.multiCodeMode === 'distinct' ? 'distinct' : 'shuffle';

    const normalizedMetadata: ExamMetadata = {
      ...metadata,
      subject: 'Toán',
      curriculum: 'Kết nối tri thức với cuộc sống',
      grade: normalizedGrade,
      codeCount,
      multiCodeMode,
    };

    const { avoidPromptList: baseAvoidList, priorCorpus: basePriorCorpus } =
      this.collectExistingQuestionContext(normalizedMetadata);

    let exams: CodeExam[] = [];
    let answerKeys: ExamAnswerKey[] = [];
    let finalMatrix = [] as ExamPackage['matrix'];
    let finalSpec = [] as ExamPackage['specification'];

    if (multiCodeMode === 'distinct' && codeCount > 1) {
      const distinctSetsCount = Math.min(codeCount, MAX_DISTINCT_AI_SETS);
      const accumulatedAvoid = [...baseAvoidList];
      const accumulatedCorpus = [...basePriorCorpus];
      const distinctBaseQuestionSets: Question[][] = [];

      for (let setIdx = 0; setIdx < distinctSetsCount; setIdx++) {
        const examCodeStr = String(101 + setIdx);
        const labelPrefix = `[Mã đề ${examCodeStr} — ${setIdx + 1}/${distinctSetsCount}] `;

        const setResult = await this.generateSingleValidatedSet({
          metadata: normalizedMetadata,
          avoidPromptList: accumulatedAvoid.slice(0, 60),
          priorCorpus: accumulatedCorpus,
          variantLabel: `Mã đề ${examCodeStr} — Phiên bản câu hỏi độc lập ${setIdx + 1}/${distinctSetsCount}`,
          onProgress,
          labelPrefix,
        });

        if (setIdx === 0) {
          finalMatrix = setResult.matrix;
          finalSpec = setResult.specification;
        }

        // Gắn mã định danh riêng biệt theo từng mã đề để không bị đè lẫn nhau khi chỉnh sửa/tái tạo 1 câu
        const scopedQuestions: Question[] = setResult.questions.map((q, qIdx) => {
          const baseId = `c${examCodeStr}-base-${q.partType.toLowerCase()}-${qIdx + 1}`;
          return {
            ...q,
            id: `${baseId}-c${examCodeStr}-q${q.number}`,
            baseQuestionId: baseId,
          };
        });

        distinctBaseQuestionSets.push(scopedQuestions);
        const codeExam: CodeExam = {
          code: examCodeStr,
          questions: scopedQuestions,
        };
        exams.push(codeExam);
        answerKeys.push(ShuffleEngine.buildAnswerKeyForExam(codeExam));

        // Đưa toàn bộ câu hỏi vừa sinh của mã đề này lên ĐẦU danh sách cấm trùng cho mã đề tiếp theo
        const newlyGeneratedAvoid = scopedQuestions.map((q) => formatAvoidFingerprint(q));
        const newlyGeneratedCorpus = scopedQuestions.map((q) => extractQuestionSignature(q));
        accumulatedAvoid.unshift(...newlyGeneratedAvoid);
        accumulatedCorpus.unshift(...newlyGeneratedCorpus);
      }

      // Nếu người dùng yêu cầu nhiều hơn 4 mã đề ở chế độ distinct, xáo trộn bổ sung từ 4 bộ câu hỏi độc lập
      if (codeCount > distinctSetsCount) {
        if (onProgress) {
          onProgress(`Đang tạo thêm ${codeCount - distinctSetsCount} mã đề đảo từ ${distinctSetsCount} bộ câu hỏi độc lập...`);
        }
        for (let extraIdx = distinctSetsCount; extraIdx < codeCount; extraIdx++) {
          const examCodeStr = String(101 + extraIdx);
          const sourceSet = distinctBaseQuestionSets[extraIdx % distinctSetsCount];
          const shuffledPair = ShuffleEngine.generateMultipleExamCodes(sourceSet, 2);
          const variantExam = shuffledPair.exams[1] || shuffledPair.exams[0];
          const retaggedQuestions = variantExam.questions.map((q) => ({
            ...q,
            id: `${q.baseQuestionId || q.id}-c${examCodeStr}-q${q.number}`,
          }));
          const extraCodeExam: CodeExam = {
            code: examCodeStr,
            questions: retaggedQuestions,
          };
          exams.push(extraCodeExam);
          answerKeys.push(ShuffleEngine.buildAnswerKeyForExam(extraCodeExam));
        }
      }
    } else {
      const singleSet = await this.generateSingleValidatedSet({
        metadata: normalizedMetadata,
        avoidPromptList: baseAvoidList,
        priorCorpus: basePriorCorpus,
        onProgress,
      });

      finalMatrix = singleSet.matrix;
      finalSpec = singleSet.specification;

      if (onProgress) {
        onProgress(`Đang xáo trộn và sinh ${codeCount} mã đề kiểm tra...`);
      }

      const generatedCodes = ShuffleEngine.generateMultipleExamCodes(
        singleSet.questions,
        codeCount
      );
      exams = generatedCodes.exams;
      answerKeys = generatedCodes.answerKeys;
    }

    if (onProgress) onProgress('Đã hoàn tất khởi tạo gói đề thi!');

    const examPackage: ExamPackage = {
      id: `exam-pack-${Date.now()}`,
      createdAt: new Date().toISOString(),
      metadata: normalizedMetadata,
      matrix: finalMatrix,
      specification: finalSpec,
      exams,
      answerKeys,
    };

    const validatedPackageResult = LatexPostProcessingValidator.validateAndCorrectExamPackage(examPackage);
    return validatedPackageResult.examPackage;
  }

  static async generateExam(
    metadata: ExamMetadata,
    onProgress?: (message: string) => void
  ): Promise<ExamPackage> {
    return this.generateExamPackage(metadata, onProgress);
  }

  /**
   * Tạo lại riêng 1 câu hỏi cụ thể bằng AI dựa trên yêu cầu/góp ý của giáo viên
   */
  static async regenerateSingleQuestion(params: {
    originalQuestion: Question;
    metadata: ExamMetadata;
    teacherPrompt?: string;
    existingQuestions?: Question[];
    extraAvoidTexts?: string[];
    onProgress?: (message: string) => void;
  }): Promise<Question> {
    const {
      originalQuestion,
      metadata,
      teacherPrompt,
      existingQuestions = [],
      extraAvoidTexts = [],
      onProgress,
    } = params;

    const normalizedGrade = ['Khối 6', 'Khối 7', 'Khối 8', 'Khối 9'].includes(metadata.grade)
      ? metadata.grade
      : 'Khối 6';
    const normalizedMetadata: ExamMetadata = {
      ...metadata,
      subject: 'Toán',
      curriculum: 'Kết nối tri thức với cuộc sống',
      grade: normalizedGrade,
    };

    if (onProgress) onProgress('Đang chuẩn bị yêu cầu tái tạo câu hỏi Toán KNTT chuẩn Công văn 7991...');

    const systemInstruction = PromptEngine.getSystemInstruction();
    const prompt = PromptEngine.buildRegenerateQuestionPrompt(
      originalQuestion,
      normalizedMetadata,
      teacherPrompt,
      existingQuestions,
      extraAvoidTexts
    );

    const settings = StorageEngine.getSettings();
    const customApiKey = settings.customApiKey?.trim() || '';
    const selectedModel = normalizeSelectedModel(settings.selectedModel);
    const reasoningLevel = settings.reasoningLevel || 'XHIGH';

    if (onProgress) {
      onProgress(`Đang gửi yêu cầu tới ${formatModelDisplayName(selectedModel)} (Mức suy luận: ${reasoningLevel})...`);
    }

    const rawText = await callGeminiApi({
      prompt,
      systemInstruction,
      responseMimeType: 'application/json',
      customApiKey,
      model: selectedModel,
      reasoningLevel,
      onStatusUpdate: onProgress,
    });

    if (!rawText) {
      throw new Error('Gemini API không phản hồi dữ liệu câu hỏi.');
    }

    if (onProgress) onProgress('Đang chuẩn hóa và kiểm tra cấu trúc câu hỏi mới...');

    const parsed = safeJsonParse(rawText);

    if (!parsed || typeof parsed !== 'object') {
      throw new Error('Dữ liệu câu hỏi mới từ AI không đúng cấu trúc JSON hợp lệ.');
    }

    const cleanContent = cleanQuestionText(
      typeof parsed.content === 'string' ? parsed.content.trim() : originalQuestion.content
    );

    const q: Question = {
      id: originalQuestion.id,
      baseQuestionId: originalQuestion.baseQuestionId || originalQuestion.id,
      partType: originalQuestion.partType,
      partTitle:
        originalQuestion.partTitle ||
        (originalQuestion.partType === 'PART1'
          ? 'PHẦN I'
          : originalQuestion.partType === 'PART2'
          ? 'PHẦN II'
          : originalQuestion.partType === 'PART3'
          ? 'PHẦN III'
          : 'PHẦN IV'),
      number: originalQuestion.number,
      content: cleanContent,
      cognitiveLevel: normalizeCognitiveLevel(parsed.cognitiveLevel || originalQuestion.cognitiveLevel),
      points: typeof parsed.points === 'number' ? parsed.points : originalQuestion.points,
      topic:
        typeof parsed.topic === 'string' && parsed.topic.trim()
          ? parsed.topic.trim()
          : originalQuestion.topic || metadata.chapterTitle,
      competency: typeof parsed.competency === 'string' ? parsed.competency.trim() : originalQuestion.competency,
      competencyCode:
        typeof parsed.competencyCode === 'string' ? parsed.competencyCode.trim() : originalQuestion.competencyCode,
      explanation: typeof parsed.explanation === 'string' ? cleanQuestionText(parsed.explanation.trim()) : undefined,
      svgDiagram:
        typeof parsed.svgDiagram === 'string' && parsed.svgDiagram.includes('<svg')
          ? parsed.svgDiagram.trim()
          : undefined,
    };

    if (originalQuestion.partType === 'PART1') {
      const rawOpts = Array.isArray(parsed.options) ? parsed.options : [];
      const keys: ('A' | 'B' | 'C' | 'D')[] = ['A', 'B', 'C', 'D'];
      const normalizedOpts = keys.map((k, idx) => {
        const item = rawOpts.find((o: any) => String(o.key).toUpperCase() === k) || rawOpts[idx];
        return {
          key: k,
          content: item && item.content ? cleanQuestionText(String(item.content).trim()) : '',
        };
      });
      q.options = normalizedOpts;
      const parsedOpt = parsed.correctOption ? String(parsed.correctOption).toUpperCase().trim() : '';
      q.correctOption = ['A', 'B', 'C', 'D'].includes(parsedOpt) ? (parsedOpt as any) : 'A';
    } else if (originalQuestion.partType === 'PART2') {
      const rawStmts = Array.isArray(parsed.trueFalseStatements) ? parsed.trueFalseStatements : [];
      const keys: ('a' | 'b' | 'c' | 'd')[] = ['a', 'b', 'c', 'd'];
      const normalizedStmts = keys.map((k, idx) => {
        const item = rawStmts.find((s: any) => String(s.key).toLowerCase() === k) || rawStmts[idx];
        return {
          key: k,
          content: item && item.content ? cleanQuestionText(String(item.content).trim()) : '',
          isCorrect: item ? Boolean(item.isCorrect) : false,
        };
      });
      q.trueFalseStatements = normalizedStmts;
    } else if (originalQuestion.partType === 'PART3') {
      q.shortAnswer = typeof parsed.shortAnswer === 'string' ? cleanQuestionText(parsed.shortAnswer.trim()) : '';
    } else if (originalQuestion.partType === 'PART4') {
      q.essayAnswerGuide =
        typeof parsed.essayAnswerGuide === 'string' ? cleanQuestionText(parsed.essayAnswerGuide.trim()) : '';
      if (Array.isArray(parsed.rubric)) {
        q.rubric = parsed.rubric.map((r: any) => ({
          criteria: typeof r.criteria === 'string' ? cleanQuestionText(r.criteria) : '',
          points: typeof r.points === 'number' ? r.points : 0.5,
          description: typeof r.description === 'string' ? cleanQuestionText(r.description) : '',
        }));
      }
    }

    if (onProgress) onProgress('Đã hoàn tất tạo câu hỏi mới!');

    const validatedQ = LatexPostProcessingValidator.validateAndCorrectQuestion(q).question;
    return validatedQ;
  }
}
