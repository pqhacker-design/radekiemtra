import {
  ExamMetadata,
  MatrixRow,
  Question,
  SpecRow,
  calculateExamScores,
  normalizeCognitiveLevel,
  scaleScoresToQuarters,
} from '../types';
import { safeJsonParse } from './jsonRepair';
import { normalizeNewlines, parseRequirementsByLevel, combineRequirementsByLevel, cleanExplanationAndNotes } from '../utils/textUtils';
import { inferQuestionCompetency } from '../utils/competencyUtils';
import { LatexPostProcessingValidator } from './latexValidator';

export interface ValidationResult {
  isValid: boolean;
  errors: string[];
  warnings: string[];
  matrix: MatrixRow[];
  specification: SpecRow[];
  questions: Question[];
}

export function cleanQuestionText(text: string): string {
  if (!text) return text;
  let str = LatexPostProcessingValidator.correctString(cleanExplanationAndNotes(normalizeNewlines(text)));


  // 1. Loại bỏ các nhãn mã mức độ thừa như [NB_TL], [TH_TL], [VD_TL], [VDC_TL], [NB_TN], [NB],...
  str = str.replace(/\s*\[(NB|TH|VD|VDC|REMEMBER|UNDERSTAND|APPLY|ADVANCED)(_(TL|TN|TF|SA))?\]\s*/gi, ' ');

  // 1a. Sửa lỗi AI dùng TeX Greek letter / backslash trước tiếng Việt (như \Chi ều -> Chiều, \Di ện -> Diện)
  str = str.replace(/\\Chi\s*ều\b/gi, 'Chiều');
  str = str.replace(/\\chi\s*ều\b/gi, 'chiều');
  str = str.replace(/X\s*ều\b/g, 'Chiều');
  str = str.replace(/\\Di\s*ện\b/gi, 'Diện');
  str = str.replace(/\\di\s*ện\b/gi, 'diện');

  // 1b. Dọn dẹp các dấu gạch chéo ngược thừa dính vào trước từ tiếng Việt
  str = str.replace(/\\([A-Za-z]*[àáảãạâầấẩẫậăằắẳẵặèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵđ][A-Za-zàáảãạâầấẩẫậăằắẳẵặèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵđ]*)/g, '$1');

  // 2. Chuyển mã TeX accent / \text{} đặc biệt sang Unicode Tiếng Việt chuẩn
  str = str.replace(/\\text\{\\dh\}/gi, 'đ');
  str = str.replace(/\\text\{\\DH\}/gi, 'Đ');
  str = str.replace(/\\text\{\\textquoteright\}/gi, "'");
  str = str.replace(/\\text\{\\underline\{u\}\}/gi, 'ư');
  str = str.replace(/\\text\{\\hat\{o\}\}/gi, 'ô');
  str = str.replace(/\\text\{\\hat\{e\}\}/gi, 'ê');
  str = str.replace(/\\text\{\\hat\{a\}\}/gi, 'â');
  str = str.replace(/v\\grave\{?a\}?/gi, 'và');
  str = str.replace(/c\\'o/gi, 'có');
  str = str.replace(/c\\'a/gi, 'cá');
  str = str.replace(/b\\`ang/gi, 'bằng');

  // 3. Xử lý khoảng trắng quanh dấu phẩy phẩy biến số phẩy (A 'B' -> A'B', A ' -> A')
  str = str.replace(/([A-Z])\s+'\s*([A-Z])/g, "$1'$2");
  str = str.replace(/([A-Z])\s+'/g, "$1'");

  // 4. Làm sạch \text{ cm}, extcm, \text{ kg}, extkg ở văn bản thường
  str = str.replace(/(\d+)\s*(?:\\text\{\s*cm\s*\}|extcm\b)/g, '$1 cm');
  str = str.replace(/\\text\{\s*cm\s*\}/g, 'cm');
  str = str.replace(/(\d+)\s*(?:\\text\{\s*kg\s*\}|extkg\b)/g, '$1 kg');
  str = str.replace(/\\text\{\s*kg\s*\}/g, 'kg');
  str = str.replace(/(\d+)\s*(?:\\text\{\s*m\s*\}|extm\b)/g, '$1 m');
  str = str.replace(/\\text\{\s*m\s*\}/g, 'm');

  // 5. Tách từ tiếng Việt dính vào biến số toán học (sử dụng a-z chuẩn)
  str = str.replace(/([a-zàáảãạâầấẩẫậăằắẳẵặèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵđ])([A-Z]{1,4}\b)/g, '$1 $2');
  str = str.replace(/([a-zàáảãạâầấẩẫậăằắẳẵặèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵđ])(\d+)/g, '$1 $2');
  str = str.replace(/(\d+)\s*cm([a-zàáảãạâầấẩẫậăằắẳẵặèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵđ])/g, '$1 cm $2');

  // 6a. Chuẩn hóa nhiệt độ độ C: -1{,}8\circC, 25^\circC, 25 ^\circ C, 25° C -> 25°C
  str = str.replace(/(-?\d+(?:(?:[.,]|\{,\})\d+)?)\s*(?:\\?\^?\{?\\?circ\}?\s*(?:\\text\{C\}|\\mathrm\{C\}|C\b)|\^\s*°\s*C\b|°\s*C\b)/g, (m, num) => {
    const cleanNum = num.replace(/\{,\}/g, ',');
    return `${cleanNum}°C`;
  });

  // 6b. Chuẩn hóa góc độ: 60\circ, 50\circ -> 50°
  str = str.replace(/([0-9]+(?:[.,{}]\d+)?)\s*(?:\\\^?\{?circ\}?|\^\s*°|°)(?!\s*[a-zA-Z])/g, (m, num) => {
    const cleanNum = num.replace(/\{,\}/g, ',');
    return `${cleanNum}°`;
  });

  // 6c. Chuẩn hóa triệt để các dấu gạch chéo ngược thừa trước begin/end hệ phương trình trước khi tách khối toán
  str = str.replace(/\\{2,}(begin|end)\{(cases|aligned|array|matrix|pmatrix|bmatrix)\}/g, '\\$1{$2}');
  str = str.replace(/\\+\s*\\+(begin|end)\{(cases|aligned|array|matrix|pmatrix|bmatrix)\}/g, '\\$1{$2}');

  // 7. Chuyển đổi các dấu xuống dòng kiểu LaTeX '\\' còn sót NGOÀI khối công thức toán thành ngắt dòng thực sự '\n'
  const mathBlockRegex = /(\$\$[\s\S]*?\$\$|\$[^\$]+?\$|\\+begin\{(?:cases|aligned|array|matrix|pmatrix|bmatrix)\}[\s\S]*?\\+end\{(?:cases|aligned|array|matrix|pmatrix|bmatrix)\})/g;
  const parts = str.split(mathBlockRegex);
  for (let i = 0; i < parts.length; i += 2) {
    if (!parts[i]) continue;
    let p = parts[i];
    p = p.replace(/\\+([0-9]+[.)])/g, '\n$1');
    p = p.replace(/\\+([a-zA-Z][.)])/g, '\n$1');
    p = p.replace(/\\\\+/g, '\n');
    parts[i] = p;
  }
  str = parts.join('');

  return LatexPostProcessingValidator.correctString(str).trim();
}

export class ValidationEngine {
  /**
   * Phân tích và kiểm tra tính hợp lệ của JSON do AI trả về
   */
  static validateAndRepair(
    rawText: string,
    metadata: ExamMetadata
  ): ValidationResult {
    const errors: string[] = [];
    const warnings: string[] = [];

    let parsed: any = null;

    try {
      parsed = safeJsonParse(rawText);
    } catch (e: any) {
      errors.push(e.message || 'Dữ liệu AI trả về không phải định dạng JSON hợp lệ.');
      return {
        isValid: false,
        errors,
        warnings,
        matrix: [],
        specification: [],
        questions: [],
      };
    }

    const rawMatrix = Array.isArray(parsed.matrix) ? parsed.matrix : [];
    const rawSpec = Array.isArray(parsed.specification)
      ? parsed.specification
      : [];
    // Trích xuất linh hoạt mảng rawQuestions từ mọi cấu trúc có thể có từ AI
    let rawQuestions: any[] = [];
    if (Array.isArray(parsed)) {
      rawQuestions = parsed;
    } else if (Array.isArray(parsed.questions)) {
      rawQuestions = parsed.questions;
    } else if (parsed.questions && typeof parsed.questions === 'object') {
      const vals = Object.values(parsed.questions);
      for (const v of vals) {
        if (Array.isArray(v)) {
          rawQuestions.push(...v);
        } else if (v && typeof v === 'object') {
          rawQuestions.push(v);
        }
      }
    } else if (Array.isArray(parsed.part1) || Array.isArray(parsed.part2) || Array.isArray(parsed.part3) || Array.isArray(parsed.part4)) {
      if (Array.isArray(parsed.part1)) rawQuestions.push(...parsed.part1.map((q: any) => ({ ...q, partType: 'PART1' })));
      if (Array.isArray(parsed.part2)) rawQuestions.push(...parsed.part2.map((q: any) => ({ ...q, partType: 'PART2' })));
      if (Array.isArray(parsed.part3)) rawQuestions.push(...parsed.part3.map((q: any) => ({ ...q, partType: 'PART3' })));
      if (Array.isArray(parsed.part4)) rawQuestions.push(...parsed.part4.map((q: any) => ({ ...q, partType: 'PART4' })));
    } else if (Array.isArray(parsed.exam?.questions)) {
      rawQuestions = parsed.exam.questions;
    } else if (Array.isArray(parsed.data?.questions)) {
      rawQuestions = parsed.data.questions;
    } else if (Array.isArray(parsed.test?.questions)) {
      rawQuestions = parsed.test.questions;
    } else if (Array.isArray(parsed.danhSachCauHoi)) {
      rawQuestions = parsed.danhSachCauHoi;
    } else if (Array.isArray(parsed.cauHoi)) {
      rawQuestions = parsed.cauHoi;
    } else if (Array.isArray(parsed.items)) {
      rawQuestions = parsed.items;
    } else if (Array.isArray(parsed.deThi?.questions)) {
      rawQuestions = parsed.deThi.questions;
    } else if (Array.isArray(parsed.deKiemTra?.questions)) {
      rawQuestions = parsed.deKiemTra.questions;
    }

    // 1. Kiểm tra danh sách câu hỏi
    const repairedQuestions: Question[] = [];
    const { part1_MCQSingle, part2_MCQTrueFalse, part3_MCQShort, part4_Essay } =
      metadata.questionCounts;

    const hasCustomMatrix = Boolean(
      metadata.matrixInputMode !== 'auto' &&
      ((metadata.customMatrixContext && metadata.customMatrixContext.trim().length >= 20) ||
        (metadata.customMatrixImages && metadata.customMatrixImages.length > 0) ||
        (metadata.customSpecContext && metadata.customSpecContext.trim().length >= 20) ||
        (metadata.customSpecImages && metadata.customSpecImages.length > 0))
    );

    const configuredScoreSummary = calculateExamScores(metadata.questionCounts);
    const configuredEssayDetails =
      !hasCustomMatrix && (metadata.questionCounts.part4_Essay || 0) > 0
        ? configuredScoreSummary.essayDetails
        : [];

    const part1Questions = rawQuestions.filter((q) => q.partType === 'PART1');
    const part2Questions = rawQuestions.filter((q) => q.partType === 'PART2');
    const part3Questions = rawQuestions.filter((q) => q.partType === 'PART3');
    const part4Questions = rawQuestions.filter((q) => q.partType === 'PART4');

    if (!hasCustomMatrix) {
      if (part1Questions.length !== part1_MCQSingle) {
        warnings.push(
          `Số câu Phần I khác yêu cầu (Cần: ${part1_MCQSingle}, Nhận được: ${part1Questions.length}).`
        );
      }
      if (part2Questions.length !== part2_MCQTrueFalse) {
        warnings.push(
          `Số câu Phần II khác yêu cầu (Cần: ${part2_MCQTrueFalse}, Nhận được: ${part2Questions.length}).`
        );
      }
      if (part3Questions.length !== part3_MCQShort) {
        warnings.push(
          `Số câu Phần III khác yêu cầu (Cần: ${part3_MCQShort}, Nhận được: ${part3Questions.length}).`
        );
      }
      if (part4Questions.length !== part4_Essay) {
        warnings.push(
          `Số câu Phần IV khác yêu cầu (Cần: ${part4_Essay}, Nhận được: ${part4Questions.length}).`
        );
      }

      // Phát hiện lỗi nghiêm trọng: Yêu cầu đề chuẩn nhiều câu nhưng AI chỉ trả về mỗi phần 1 câu mẫu (<= 4 câu)
      const totalExpected = (part1_MCQSingle || 0) + (part2_MCQTrueFalse || 0) + (part3_MCQShort || 0) + (part4_Essay || 0);
      if (totalExpected >= 8 && rawQuestions.length <= 4) {
        errors.push(
          `AI chỉ tạo ${rawQuestions.length} câu hỏi mẫu thay vì đầy đủ ${totalExpected} câu theo cấu trúc ma trận (Phần I: ${part1_MCQSingle}, Phần II: ${part2_MCQTrueFalse}, Phần III: ${part3_MCQShort}, Phần IV: ${part4_Essay}). Vui lòng bấm tạo lại để sinh đầy đủ đề.`
        );
      }
    }

    // Đánh số lại câu hỏi theo từng phần
    let p1Num = 1;
    let p2Num = 1;
    let p3Num = 1;
    let p4Num = 1;

    for (const rawItem of rawQuestions) {
      if (!rawItem) continue;
      let q = rawItem;

      // Hỗ trợ trường hợp AI trả về mảng chuỗi văn bản câu hỏi
      if (typeof q === 'string') {
        const strQ = q.trim();
        const optMatch = strQ.match(/^([\s\S]*?)(?:[\n\r]+|\s{2,})(?:A[\.\)]\s*)([\s\S]*?)(?:[\n\r]+|\s{2,})(?:B[\.\)]\s*)([\s\S]*?)(?:[\n\r]+|\s{2,})(?:C[\.\)]\s*)([\s\S]*?)(?:[\n\r]+|\s{2,})(?:D[\.\)]\s*)([\s\S]*)$/i);
        if (optMatch) {
          q = {
            content: optMatch[1].trim(),
            partType: 'PART1',
            options: [
              { key: 'A', content: optMatch[2].trim() },
              { key: 'B', content: optMatch[3].trim() },
              { key: 'C', content: optMatch[4].trim() },
              { key: 'D', content: optMatch[5].trim() },
            ],
          };
        } else {
          q = { content: strQ };
        }
      } else if (Array.isArray(q)) {
        q = {
          content: q[0],
          options: q.slice(1),
        };
      }

      const partType = q.partType || (
        q.type === 'TF' ? 'PART2' :
        q.type === 'SA' ? 'PART3' :
        q.type === 'ESSAY' ? 'PART4' : 'PART1'
      );

      let num = p1Num++;
      if (partType === 'PART2') num = p2Num++;
      else if (partType === 'PART3') num = p3Num++;
      else if (partType === 'PART4') num = p4Num++;

      const matchingEssayDetail = partType === 'PART4' ? configuredEssayDetails[num - 1] : undefined;

      const normalizedCogLevel =
        matchingEssayDetail?.cognitiveLevel
          ? normalizeCognitiveLevel(matchingEssayDetail.cognitiveLevel)
          : normalizeCognitiveLevel(q.cognitiveLevel);

      let calculatedPoint = 0.25;
      if (hasCustomMatrix && typeof q.points === 'number' && q.points > 0) {
        calculatedPoint = q.points;
      } else if (partType === 'PART1') {
        calculatedPoint = metadata.questionCounts.part1_PointsPerQuestion ?? (typeof q.points === 'number' && q.points > 0 ? q.points : 0.25);
      } else if (partType === 'PART2') {
        calculatedPoint = metadata.questionCounts.part2_PointsPerQuestion ?? (typeof q.points === 'number' && q.points > 0 ? q.points : 1.0);
      } else if (partType === 'PART3') {
        calculatedPoint = metadata.questionCounts.part3_PointsPerQuestion ?? (typeof q.points === 'number' && q.points > 0 ? q.points : 0.5);
      } else if (partType === 'PART4') {
        if (matchingEssayDetail && matchingEssayDetail.points > 0) {
          calculatedPoint = Math.round(matchingEssayDetail.points * 100) / 100;
        } else {
          calculatedPoint = typeof q.points === 'number' && q.points > 0
            ? q.points
            : (normalizedCogLevel === 'ADVANCED'
                ? metadata.questionCounts.part4_AdvancedPoints ?? 1.0
                : 1.0);
        }
      }

      // Tìm kiếm nội dung câu hỏi từ mọi trường có thể (tránh lỗi lấy số thứ tự 0, 1)
      let resolvedContent = '';
      const candidateContentFields = [
        q.content,
        q.question,
        q.questionText,
        q.prompt,
        q.stem,
        q.text,
        q.cauHoi,
        q.noiDung,
        q.noiDungCauHoi,
        q.deBai,
        q.title,
        q.body,
        q.problem,
        q.statement,
        q.description,
        q.detail,
      ];

      for (const cand of candidateContentFields) {
        if (cand !== undefined && cand !== null) {
          const candStr = String(cand).trim();
          // Bỏ qua nếu rỗng hoặc chỉ là số đơn thuần như "0", "1", "2"
          if (candStr.length > 0 && !/^\d+$/.test(candStr)) {
            resolvedContent = candStr;
            break;
          }
        }
      }

      if (!resolvedContent) {
        if (typeof q.content === 'string' && q.content.trim() && !/^\d+$/.test(q.content.trim())) {
          resolvedContent = q.content.trim();
        } else if (typeof q.explanation === 'string' && q.explanation.trim()) {
          resolvedContent = q.explanation.trim();
        } else {
          resolvedContent = 'Nội dung câu hỏi chưa cập nhật.';
        }
        if (/^\d+$/.test(resolvedContent) || resolvedContent === 'Nội dung câu hỏi chưa cập nhật.') {
          errors.push(`Câu ${num} (${partType}) thiếu nội dung câu hỏi hoặc AI chỉ trả về số thứ tự ("${resolvedContent}").`);
        }
      }

      // Với câu Tự luận (PART4), loại bỏ nhãn điểm thừa do AI tự chèn vào đầu đề bài (VD: "(1,5 điểm) ...")
      // để tránh mâu thuẫn với điểm số chính xác của câu hỏi
      if (partType === 'PART4' && resolvedContent) {
        const strippedContent = resolvedContent
          .replace(/^\s*(?:Câu\s*\d+\s*)?[\(\[]\s*\d+(?:[.,]\d+)?\s*(?:điểm|đ)\s*[\)\]]\s*[:.\-–]?\s*/i, '')
          .trim();
        if (strippedContent.length > 0) {
          resolvedContent = strippedContent;
        }
      }

      const validQuestion: Question = {
        id: q.id || `gen-q-${Math.random().toString(36).substring(2, 9)}`,
        partType: partType,
        partTitle:
          q.partTitle ||
          (partType === 'PART1'
            ? 'PHẦN I. Câu hỏi trắc nghiệm nhiều phương án lựa chọn'
            : partType === 'PART2'
            ? 'PHẦN II. Câu hỏi trắc nghiệm Đúng/Sai'
            : partType === 'PART3'
            ? 'PHẦN III. Câu hỏi trắc nghiệm trả lời ngắn'
            : 'PHẦN IV. Tự luận'),
        number: num,
        content: cleanQuestionText(resolvedContent),
        cognitiveLevel: normalizedCogLevel,
        points: calculatedPoint,
        topic: q.topic || metadata.chapterTitle || 'Kiến thức chung',
        competency: q.competency || inferQuestionCompetency(metadata.subject, partType, normalizedCogLevel, q.topic || metadata.chapterTitle).name,
        competencyCode: q.competencyCode || inferQuestionCompetency(metadata.subject, partType, normalizedCogLevel, q.topic || metadata.chapterTitle).code,
        explanation: cleanQuestionText(q.explanation || q.solution || q.guide || q.loiGiai || ''),
        svgDiagram: q.svgDiagram || undefined,
        solutionDiagramSvg: q.solutionDiagramSvg || undefined,
      };

      if (partType === 'PART1') {
        let validOptions: { key: 'A' | 'B' | 'C' | 'D'; content: string }[] = [];
        const rawOpts = q.options || q.choices || q.answers || q.phuongAn || q.dapAn || q.luaChon;

        if (Array.isArray(rawOpts) && rawOpts.length > 0) {
          validOptions = rawOpts.slice(0, 4).map((opt: any, index: number) => {
            const defaultKey = String.fromCharCode(65 + index) as 'A' | 'B' | 'C' | 'D';
            if (typeof opt === 'string') {
              const cleaned = opt.replace(/^[A-Da-d][.)]\s*/, '').trim();
              return { key: defaultKey, content: cleanQuestionText(cleaned || opt) };
            }
            const key = (opt.key || opt.label || opt.option || defaultKey).toUpperCase() as 'A' | 'B' | 'C' | 'D';
            const optContent = opt.content || opt.text || opt.value || opt.noiDung || opt.title || '';
            return {
              key: ['A', 'B', 'C', 'D'].includes(key) ? key : defaultKey,
              content: cleanQuestionText(String(optContent || '')),
            };
          });
        } else if (rawOpts && typeof rawOpts === 'object' && !Array.isArray(rawOpts)) {
          // Đối tượng dạng { "A": "...", "B": "...", "C": "...", "D": "..." }
          const keys: ('A' | 'B' | 'C' | 'D')[] = ['A', 'B', 'C', 'D'];
          validOptions = keys.map((k) => ({
            key: k,
            content: cleanQuestionText(String(rawOpts[k] || rawOpts[k.toLowerCase()] || '')),
          }));
        }

        // Bổ sung các phương án còn thiếu nếu có ít hơn 4 phương án nhưng không ghi đè các phương án thật đã có
        const letters: ('A' | 'B' | 'C' | 'D')[] = ['A', 'B', 'C', 'D'];
        for (let i = 0; i < 4; i++) {
          if (!validOptions[i] || !validOptions[i].content) {
            validOptions[i] = {
              key: letters[i],
              content: validOptions[i]?.content || `Phương án ${letters[i]}`,
            };
          }
        }

        // Kiểm tra xem phương án có bị rỗng hoàn toàn hoặc 100% placeholder không
        const arePlaceholders = validOptions.every((opt) =>
          !opt.content ||
          opt.content.trim() === '' ||
          /^phương án\s+[a-d]$/i.test(opt.content.trim())
        );

        if (arePlaceholders) {
          errors.push(`Câu ${num} (Phần I) thiếu nội dung phương án A, B, C, D (AI không sinh các phương án cụ thể).`);
        }
        validQuestion.options = validOptions;

        const rawCorrect = q.correctOption || q.correctAnswer || q.answer || q.dapAn || q.dapAnDung || 'A';
        const matchedKey = String(rawCorrect).trim().toUpperCase().match(/[A-D]/);
        validQuestion.correctOption = (matchedKey ? matchedKey[0] : 'A') as 'A' | 'B' | 'C' | 'D';
      } else if (partType === 'PART2') {
        const rawTF = q.trueFalseStatements || q.statements || q.yDungSai || q.y || q.items || [];
        if (Array.isArray(rawTF) && rawTF.length >= 1) {
          validQuestion.trueFalseStatements = rawTF.slice(0, 4).map((tf: any, index: number) => {
            const defaultKey = String.fromCharCode(97 + index) as 'a' | 'b' | 'c' | 'd';
            if (typeof tf === 'string') {
              const cleaned = tf.replace(/^[a-da-d][.)]\s*/, '').trim();
              return { key: defaultKey, content: cleanQuestionText(cleaned || tf), isCorrect: true };
            }
            return {
              key: (tf.key || defaultKey).toLowerCase(),
              content: cleanQuestionText(tf.content || tf.text || tf.statement || ''),
              isCorrect: typeof tf.isCorrect === 'boolean' ? tf.isCorrect : true,
            };
          });
        } else {
          errors.push(`Câu ${num} (Phần II) thiếu 4 ý Đúng/Sai.`);
          validQuestion.trueFalseStatements = [
            { key: 'a', content: 'Ý a', isCorrect: true },
            { key: 'b', content: 'Ý b', isCorrect: false },
            { key: 'c', content: 'Ý c', isCorrect: true },
            { key: 'd', content: 'Ý d', isCorrect: false },
          ];
        }
      } else if (partType === 'PART3') {
        const ans = q.shortAnswer || q.answer || q.correctAnswer || q.dapAn || q.dapAnNgan || '1';
        validQuestion.shortAnswer = cleanQuestionText(String(ans));
      } else if (partType === 'PART4') {
        const guide = q.essayAnswerGuide || q.answerGuide || q.explanation || q.solution || q.huongDanCham || 'Hướng dẫn chấm...';
        validQuestion.essayAnswerGuide = cleanQuestionText(String(guide));
        validQuestion.rubric = Array.isArray(q.rubric || q.rubrics || q.thangDiem)
          ? (q.rubric || q.rubrics || q.thangDiem).map((r: any) => ({
              ...r,
              criteria: cleanQuestionText(r.criteria || r.tieuChi || ''),
              description: cleanQuestionText(r.description || r.moTa || ''),
              points: typeof r.points === 'number' ? r.points : Number(r.points) || 0.5,
            }))
          : [];
      }

      repairedQuestions.push(validQuestion);
    }

    if (repairedQuestions.length === 0) {
      errors.push('AI không sinh ra bất kỳ câu hỏi nào trong đề thi.');
    }

    // 1a. ĐẢM BẢO CÂU HỎI VẬN DỤNG CAO (ADVANCED / VDC) KHI TỶ LỆ VDC > 0
    // Khắc phục trường hợp AI bị nhầm cột Vận dụng của ma trận CV 7991 nên gán toàn bộ câu khó thành 'APPLY' thay vì 'ADVANCED'
    const requestedAdvPct = Number(metadata.cognitiveRatio?.advanced || 0);
    const part4List = repairedQuestions.filter((q) => q.partType === 'PART4');
    const customMatrixMentionsVdc = Boolean(
      hasCustomMatrix &&
      /(\bVDC\b|vận dụng cao)/i.test(
        `${metadata.customMatrixContext || ''} ${metadata.customSpecContext || ''}`
      )
    );

    if (repairedQuestions.length > 0 && ((!hasCustomMatrix && requestedAdvPct > 0) || customMatrixMentionsVdc)) {
      const configuredAdvP4 =
        part4List.length > 0
          ? metadata.questionCounts.part4_AdvancedCount !== undefined
            ? metadata.questionCounts.part4_AdvancedCount
            : Math.max(1, Math.floor(part4List.length / 2))
          : 0;

      const minRequiredAdv = hasCustomMatrix
        ? 1
        : part4List.length > 0 && configuredAdvP4 > 0
        ? Math.min(part4List.length, configuredAdvP4)
        : Math.max(
            1,
            Math.min(
              Math.max(1, Math.floor(repairedQuestions.length * 0.4)),
              Math.round(repairedQuestions.length * (requestedAdvPct / 100))
            )
          );

      const currentAdvCount = repairedQuestions.filter((q) => q.cognitiveLevel === 'ADVANCED').length;
      if (currentAdvCount < minRequiredAdv) {
        const needed = minRequiredAdv - currentAdvCount;
        // Ưu tiên nâng các câu khó nhất theo thứ tự sư phạm: cuối Phần IV -> cuối Phần III -> cuối Phần II -> cuối Phần I
        const partPriority: Array<'PART4' | 'PART3' | 'PART2' | 'PART1'> = ['PART4', 'PART3', 'PART2', 'PART1'];
        const levelPriority: Array<'APPLY' | 'UNDERSTAND' | 'REMEMBER'> = ['APPLY', 'UNDERSTAND', 'REMEMBER'];
        const candidates: Question[] = [];

        for (const pType of partPriority) {
          for (const lvl of levelPriority) {
            const matched = repairedQuestions
              .filter((q) => q.partType === pType && q.cognitiveLevel === lvl)
              .reverse();
            candidates.push(...matched);
          }
        }

        let promoted = 0;
        for (const cand of candidates) {
          if (promoted >= needed) break;
          cand.cognitiveLevel = 'ADVANCED';
          promoted++;
        }
      }
    }

    // 1b. ĐẢM BẢO TỔNG ĐIỂM TOÀN ĐỀ THI VÀ PHẦN TỰ LUẬN KHỚP CHÍNH XÁC ĐIỂM SỐ RIÊNG TỪNG CÂU ĐÃ THIẾT KẾ
    if (part4List.length > 0) {
      const p1Sum = repairedQuestions
        .filter((q) => q.partType === 'PART1')
        .reduce((sum, q) => sum + (q.points || 0), 0);
      const p2Sum = repairedQuestions
        .filter((q) => q.partType === 'PART2')
        .reduce((sum, q) => sum + (q.points || 0), 0);
      const p3Sum = repairedQuestions
        .filter((q) => q.partType === 'PART3')
        .reduce((sum, q) => sum + (q.points || 0), 0);

      const targetP4Total = Math.max(0, Math.round((10.0 - (p1Sum + p2Sum + p3Sum)) * 100) / 100);
      const configuredDetails = configuredEssayDetails;

      if (configuredDetails.length > 0) {
        const configuredSlice = configuredDetails.slice(0, part4List.length);
        const configuredSliceSum = configuredSlice.reduce((s, d) => s + (Number(d.points) || 0), 0);

        if (
          configuredDetails.length >= part4List.length &&
          (Math.abs(configuredSliceSum - targetP4Total) <= 0.01 ||
            (part4List.length === configuredDetails.length &&
              Math.abs(configuredSliceSum - configuredScoreSummary.part4Score) <= 0.01))
        ) {
          // Giữ tuyệt đối chính xác điểm từng câu tự luận mà giáo viên đã thiết kế (VD: Câu 1 = 1đ, Câu 2 = 2đ)
          part4List.forEach((q, idx) => {
            q.points = Math.round((Number(configuredDetails[idx].points) || q.points || 1.0) * 100) / 100;
          });
        } else {
          // Nếu số câu AI sinh lệch nhẹ với thiết kế -> giữ nguyên tỷ lệ trọng số giữa các câu thay vì chia đều
          const weights = part4List.map((q, idx) => Number(configuredDetails[idx]?.points) || q.points || 1.0);
          const scaled = scaleScoresToQuarters(weights, targetP4Total);
          part4List.forEach((q, idx) => {
            q.points = scaled[idx] ?? q.points;
          });
        }
      } else {
        const currentP4Sum = part4List.reduce((sum, q) => sum + (q.points || 0), 0);
        if (Math.abs(currentP4Sum - targetP4Total) > 0.01) {
          const weights = part4List.map((q) => (typeof q.points === 'number' && q.points > 0 ? q.points : 1.0));
          const scaled = scaleScoresToQuarters(weights, targetP4Total);
          part4List.forEach((q, idx) => {
            q.points = scaled[idx] ?? q.points;
          });
        }
      }

      // Luôn cân bằng lại rubric từng câu tự luận cho khớp tuyệt đối với trường points của câu đó
      // Ưu tiên làm tròn theo bước 0.25đ chuẩn chấm thi Toán THCS nếu khả thi
      part4List.forEach((q) => {
        if (Array.isArray(q.rubric) && q.rubric.length > 0 && typeof q.points === 'number' && q.points > 0) {
          const currentRubricSum = q.rubric.reduce((s, r) => s + (Number(r.points) || 0), 0);
          if (Math.abs(currentRubricSum - q.points) > 0.01) {
            const isQuarterMultiple = Math.abs(q.points * 4 - Math.round(q.points * 4)) < 0.001;
            if (isQuarterMultiple && q.rubric.length * 0.25 <= q.points + 0.001) {
              const rubricWeights = q.rubric.map((r) => (Number(r.points) > 0 ? Number(r.points) : 0.25));
              const scaledRubric = scaleScoresToQuarters(rubricWeights, q.points);
              q.rubric.forEach((r, rIdx) => {
                r.points = scaledRubric[rIdx] ?? r.points;
              });
            } else if (currentRubricSum > 0) {
              const ratio = q.points / currentRubricSum;
              let rAccum = 0;
              q.rubric.forEach((r, rIdx) => {
                if (rIdx === q.rubric!.length - 1) {
                  r.points = Math.max(0.1, Math.round((q.points! - rAccum) * 100) / 100);
                } else {
                  const p = Math.max(0.1, Math.round(Number(r.points) * ratio * 100) / 100);
                  r.points = p;
                  rAccum += p;
                }
              });
            } else {
              const equalStep = Math.round((q.points / q.rubric.length) * 100) / 100;
              let rAccum = 0;
              q.rubric.forEach((r, rIdx) => {
                if (rIdx === q.rubric!.length - 1) {
                  r.points = Math.max(0.1, Math.round((q.points! - rAccum) * 100) / 100);
                } else {
                  r.points = equalStep;
                  rAccum += equalStep;
                }
              });
            }
          }
        }
      });
    }

    // 2. KHỞI TẠO VÀ CHUẨN HÓA CÁC ĐƠN VỊ KIẾN THỨC CHO MA TRẬN & BẢN ĐẶC TẢ
    let processedMatrix: MatrixRow[] = [];
    let processedSpec: SpecRow[] = [];

    // Kiểm tra xem AI có trả về ma trận với nhiều đơn vị kiến thức riêng biệt không
    const hasDifferentiatedMatrix =
      Array.isArray(rawMatrix) &&
      rawMatrix.length > 1 &&
      rawMatrix.some((m: any) => m.subTopic && m.subTopic.trim() !== (rawMatrix[0]?.subTopic || '').trim());

    if (hasDifferentiatedMatrix) {
      const p1Map = new Map<number, number>();
      const p2Map = new Map<number, number>();
      const p3Map = new Map<number, number>();
      const p4Map = new Map<number, number>();
      repairedQuestions.forEach((q) => {
        if (q.partType === 'PART1') p1Map.set(q.number, q.points || 0.25);
        else if (q.partType === 'PART2') p2Map.set(q.number, q.points || 1.0);
        else if (q.partType === 'PART3') p3Map.set(q.number, q.points || 0.25);
        else if (q.partType === 'PART4') p4Map.set(q.number, q.points || 1.0);
      });

      const p2StatementsPerQ = metadata.questionCounts.part2_TFStatementsPerQuestion ?? 4;
      const defaultP1Pt = metadata.questionCounts.part1_PointsPerQuestion ?? 0.25;
      const defaultP2Pt = metadata.questionCounts.part2_PointsPerQuestion ?? 1.0;
      const defaultP3Pt = metadata.questionCounts.part3_PointsPerQuestion ?? 0.25;

      const parseCellTokens = (partObj: any): string[] => {
        if (!partObj || typeof partObj !== 'object') return [];
        const vals = [partObj.remember, partObj.understand, partObj.apply, partObj.advanced];
        const out: string[] = [];
        for (const v of vals) {
          if (v === undefined || v === null) continue;
          const s = String(v).trim();
          if (!s || s === '-' || s === '0') continue;
          const parts = s.split(/[,;+\n]/).map((t) => t.trim()).filter(Boolean);
          for (const tok of parts) {
            const rangeMatch = tok.match(/^(\d+)\s*[-–]\s*(\d+)$/);
            if (rangeMatch) {
              const start = parseInt(rangeMatch[1], 10);
              const end = parseInt(rangeMatch[2], 10);
              if (!Number.isNaN(start) && !Number.isNaN(end) && end >= start && end - start < 30) {
                for (let n = start; n <= end; n++) out.push(String(n));
                continue;
              }
            }
            out.push(tok);
          }
        }
        return out;
      };

      processedMatrix = rawMatrix.map((m: any, idx: number) => {
        const p1Tokens = parseCellTokens(m.part1);
        const p2Tokens = parseCellTokens(m.part2);
        const p3Tokens = parseCellTokens(m.part3);
        const p4Tokens = parseCellTokens(m.part4);

        let computedPts = 0;
        let hasMatchedAny = false;

        // Phần I
        p1Tokens.forEach((tok) => {
          const numMatch = tok.match(/\d+/);
          if (numMatch) {
            const n = parseInt(numMatch[0], 10);
            computedPts += p1Map.get(n) ?? defaultP1Pt;
            hasMatchedAny = true;
          }
        });

        // Phần II (tính theo ý a, b, c, d nếu ghi 1a, 1b; hoặc nguyên câu nếu chỉ ghi 1)
        p2Tokens.forEach((tok) => {
          const subMatch = tok.match(/(\d+)\s*[a-f]/i);
          if (subMatch) {
            const n = parseInt(subMatch[1], 10);
            const qFullPt = p2Map.get(n) ?? defaultP2Pt;
            computedPts += p2StatementsPerQ > 0 ? qFullPt / p2StatementsPerQ : 0.25;
            hasMatchedAny = true;
          } else {
            const numMatch = tok.match(/\d+/);
            if (numMatch) {
              const n = parseInt(numMatch[0], 10);
              computedPts += p2Map.get(n) ?? defaultP2Pt;
              hasMatchedAny = true;
            }
          }
        });

        // Phần III
        p3Tokens.forEach((tok) => {
          const numMatch = tok.match(/\d+/);
          if (numMatch) {
            const n = parseInt(numMatch[0], 10);
            computedPts += p3Map.get(n) ?? defaultP3Pt;
            hasMatchedAny = true;
          }
        });

        // Phần IV: lấy chính xác điểm riêng từng câu Tự luận (tránh trùng nếu cùng 1 câu xuất hiện ở nhiều ý như 1a, 1b)
        const uniqueP4Nums = new Set<number>();
        p4Tokens.forEach((tok) => {
          const numMatch = tok.match(/\d+/);
          if (numMatch) {
            const n = parseInt(numMatch[0], 10);
            if (!Number.isNaN(n) && n > 0) uniqueP4Nums.add(n);
          }
        });
        uniqueP4Nums.forEach((n) => {
          if (p4Map.has(n)) {
            computedPts += p4Map.get(n)!;
            hasMatchedAny = true;
          }
        });

        const fallbackPts = typeof m.totalPoints === 'number' ? m.totalPoints : 0;
        const rowPts = hasMatchedAny ? Math.round(computedPts * 100) / 100 : fallbackPts;
        const totalExamPts = metadata.totalPoints || 10.0;
        const pct = rowPts > 0
          ? Math.round((rowPts / totalExamPts) * 100 * 10) / 10
          : (typeof m.percentage === 'number' ? m.percentage : 0);
        return {
          stt: m.stt || idx + 1,
          topic: m.topic || metadata.chapterTitle || 'Chủ đề chính',
          subTopic: m.subTopic || `Đơn vị kiến thức ${idx + 1}`,
          part1: m.part1 || { remember: '', understand: '', apply: '', advanced: '' },
          part2: m.part2 || { remember: '', understand: '', apply: '', advanced: '' },
          part3: m.part3 || { remember: '', understand: '', apply: '', advanced: '' },
          part4: m.part4 || { remember: '', understand: '', apply: '', advanced: '' },
          totalQuestions: typeof m.totalQuestions === 'number' ? m.totalQuestions : 0,
          totalPoints: rowPts,
          percentage: pct,
        };
      });
    } else {
      // Phân tách đơn vị kiến thức tự động dựa trên danh sách câu hỏi thực tế hoặc topic câu hỏi
      const topicGroups = new Map<string, Question[]>();
      repairedQuestions.forEach((q) => {
        const top = (q.topic || '').trim() || metadata.chapterTitle || 'Kiến thức trọng tâm';
        if (!topicGroups.has(top)) {
          topicGroups.set(top, []);
        }
        topicGroups.get(top)!.push(q);
      });

      // Nếu chỉ có 1 topic duy nhất nhưng có nhiều câu hỏi (>= 4), tự động phân chia thành các đơn vị kiến thức logic
      if (topicGroups.size <= 1 && repairedQuestions.length >= 4) {
        const chapter = metadata.chapterTitle || 'Chuyên đề học tập';
        const partsCount = Math.min(3, Math.ceil(repairedQuestions.length / 4));
        const chunkSize = Math.ceil(repairedQuestions.length / partsCount);

        const subNames = [
          'Khái niệm, định nghĩa và tính chất cơ bản',
          'Các quy tắc tính toán và biến đổi kiến thức trọng tâm',
          'Ứng dụng giải bài tập và giải quyết tình huống thực tế',
        ];

        processedMatrix = Array.from({ length: partsCount }, (_, idx) => {
          const qsSlice = repairedQuestions.slice(idx * chunkSize, (idx + 1) * chunkSize);
          const p1Remember = qsSlice.filter((q) => q.partType === 'PART1' && q.cognitiveLevel === 'REMEMBER').map((q) => q.number).join(', ');
          const p1Understand = qsSlice.filter((q) => q.partType === 'PART1' && q.cognitiveLevel === 'UNDERSTAND').map((q) => q.number).join(', ');
          const p1Apply = qsSlice.filter((q) => q.partType === 'PART1' && (q.cognitiveLevel === 'APPLY' || q.cognitiveLevel === 'ADVANCED')).map((q) => q.number).join(', ');

          const p2Remember = qsSlice.filter((q) => q.partType === 'PART2' && q.cognitiveLevel === 'REMEMBER').map((q) => `${q.number}`).join(', ');
          const p2Understand = qsSlice.filter((q) => q.partType === 'PART2' && q.cognitiveLevel === 'UNDERSTAND').map((q) => `${q.number}`).join(', ');
          const p2Apply = qsSlice.filter((q) => q.partType === 'PART2' && (q.cognitiveLevel === 'APPLY' || q.cognitiveLevel === 'ADVANCED')).map((q) => `${q.number}`).join(', ');

          const p3Remember = qsSlice.filter((q) => q.partType === 'PART3' && q.cognitiveLevel === 'REMEMBER').map((q) => q.number).join(', ');
          const p3Understand = qsSlice.filter((q) => q.partType === 'PART3' && q.cognitiveLevel === 'UNDERSTAND').map((q) => q.number).join(', ');
          const p3Apply = qsSlice.filter((q) => q.partType === 'PART3' && (q.cognitiveLevel === 'APPLY' || q.cognitiveLevel === 'ADVANCED')).map((q) => q.number).join(', ');

          const p4Remember = qsSlice.filter((q) => q.partType === 'PART4' && q.cognitiveLevel === 'REMEMBER').map((q) => q.number).join(', ');
          const p4Understand = qsSlice.filter((q) => q.partType === 'PART4' && q.cognitiveLevel === 'UNDERSTAND').map((q) => q.number).join(', ');
          const p4Apply = qsSlice.filter((q) => q.partType === 'PART4' && (q.cognitiveLevel === 'APPLY' || q.cognitiveLevel === 'ADVANCED')).map((q) => q.number).join(', ');

          const slicePts = Math.round(qsSlice.reduce((s, q) => s + (q.points || 0), 0) * 100) / 100;

          return {
            stt: idx + 1,
            topic: chapter,
            subTopic: subNames[idx] || `Đơn vị kiến thức ${idx + 1}`,
            part1: { remember: p1Remember, understand: p1Understand, apply: p1Apply },
            part2: { remember: p2Remember, understand: p2Understand, apply: p2Apply },
            part3: { remember: p3Remember, understand: p3Understand, apply: p3Apply },
            part4: { remember: p4Remember, understand: p4Understand, apply: p4Apply },
            totalQuestions: qsSlice.length,
            totalPoints: slicePts,
            percentage: Math.round((slicePts / 10.0) * 100),
          };
        });
      } else {
        let stt = 1;
        topicGroups.forEach((qs, topName) => {
          const p1Remember = qs.filter((q) => q.partType === 'PART1' && q.cognitiveLevel === 'REMEMBER').map((q) => q.number).join(', ');
          const p1Understand = qs.filter((q) => q.partType === 'PART1' && q.cognitiveLevel === 'UNDERSTAND').map((q) => q.number).join(', ');
          const p1Apply = qs.filter((q) => q.partType === 'PART1' && (q.cognitiveLevel === 'APPLY' || q.cognitiveLevel === 'ADVANCED')).map((q) => q.number).join(', ');

          const p2Remember = qs.filter((q) => q.partType === 'PART2' && q.cognitiveLevel === 'REMEMBER').map((q) => `${q.number}`).join(', ');
          const p2Understand = qs.filter((q) => q.partType === 'PART2' && q.cognitiveLevel === 'UNDERSTAND').map((q) => `${q.number}`).join(', ');
          const p2Apply = qs.filter((q) => q.partType === 'PART2' && (q.cognitiveLevel === 'APPLY' || q.cognitiveLevel === 'ADVANCED')).map((q) => `${q.number}`).join(', ');

          const p3Remember = qs.filter((q) => q.partType === 'PART3' && q.cognitiveLevel === 'REMEMBER').map((q) => q.number).join(', ');
          const p3Understand = qs.filter((q) => q.partType === 'PART3' && q.cognitiveLevel === 'UNDERSTAND').map((q) => q.number).join(', ');
          const p3Apply = qs.filter((q) => q.partType === 'PART3' && (q.cognitiveLevel === 'APPLY' || q.cognitiveLevel === 'ADVANCED')).map((q) => q.number).join(', ');

          const p4Remember = qs.filter((q) => q.partType === 'PART4' && q.cognitiveLevel === 'REMEMBER').map((q) => q.number).join(', ');
          const p4Understand = qs.filter((q) => q.partType === 'PART4' && q.cognitiveLevel === 'UNDERSTAND').map((q) => q.number).join(', ');
          const p4Apply = qs.filter((q) => q.partType === 'PART4' && (q.cognitiveLevel === 'APPLY' || q.cognitiveLevel === 'ADVANCED')).map((q) => q.number).join(', ');

          const pts = Math.round(qs.reduce((s, q) => s + (q.points || 0), 0) * 100) / 100;

          processedMatrix.push({
            stt: stt++,
            topic: metadata.chapterTitle || 'Chủ đề chính',
            subTopic: topName,
            part1: { remember: p1Remember, understand: p1Understand, apply: p1Apply },
            part2: { remember: p2Remember, understand: p2Understand, apply: p2Apply },
            part3: { remember: p3Remember, understand: p3Understand, apply: p3Apply },
            part4: { remember: p4Remember, understand: p4Understand, apply: p4Apply },
            totalQuestions: qs.length,
            totalPoints: pts,
            percentage: Math.round((pts / 10.0) * 100),
          });
        });
      }
    }

    // Xây dựng Bản Đặc Tả (Specification) khớp chính xác với từng đơn vị kiến thức của Ma Trận
    // và nêu đầy đủ các Yêu cầu cần đạt ở các mức độ theo đúng Công văn 7991/BGDĐT
    processedSpec = processedMatrix.map((mRow, idx) => {
      const matchedRawSpec = rawSpec.find(
        (s: any) =>
          (s.subTopic && s.subTopic.trim().toLowerCase() === mRow.subTopic.trim().toLowerCase()) ||
          s.stt === mRow.stt
      ) || rawSpec[idx];

      const rawReqText = cleanQuestionText(matchedRawSpec?.requirements || '');
      const parsedReq = parseRequirementsByLevel(rawReqText);

      const subName = mRow.subTopic || `Đơn vị kiến thức ${mRow.stt}`;
      const rememberText = parsedReq.remember.trim() || `Nhận biết và phát biểu được các khái niệm, quy tắc, định nghĩa cơ bản về ${subName}.`;
      const understandText = parsedReq.understand.trim() || `Thông hiểu bản chất, giải thích được ý nghĩa và áp dụng trực tiếp các kiến thức về ${subName}.`;
      const applyText = parsedReq.apply.trim() || `Vận dụng linh hoạt các phương pháp, công thức về ${subName} để tính toán, giải quyết bài toán và liên hệ tình huống thực tế.`;

      const formattedReq = combineRequirementsByLevel({
        remember: rememberText,
        understand: understandText,
        apply: applyText,
      });

      return {
        stt: mRow.stt,
        topic: mRow.topic,
        subTopic: mRow.subTopic,
        requirements: formattedReq,
        part1: matchedRawSpec?.part1 || mRow.part1,
        part2: matchedRawSpec?.part2 || mRow.part2,
        part3: matchedRawSpec?.part3 || mRow.part3,
        part4: matchedRawSpec?.part4 || mRow.part4,
        totalPoints: mRow.totalPoints,
      };
    });

    const validatedQuestions = LatexPostProcessingValidator.validateAndCorrectQuestions(repairedQuestions).questions;

    return {
      isValid: errors.length === 0,
      errors,
      warnings,
      matrix: processedMatrix,
      specification: processedSpec,
      questions: validatedQuestions,
    };
  }
}
