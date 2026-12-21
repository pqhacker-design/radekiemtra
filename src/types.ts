/**
 * Các Kiểu dữ liệu Chuẩn cho Hệ thống AI Test Generator Pro — Chuyên biệt Môn Toán THCS (Lớp 6–9)
 * Bám sát Công văn 7991/BGDĐT & Bộ SGK Kết nối tri thức với cuộc sống (NXB Giáo dục Việt Nam)
 */

export type SubjectType = 'Toán';

export interface SubjectConfig {
  mathDomains?: ('so_dai_so' | 'hinh_hoc_do_luong' | 'thong_ke_xac_suat')[]; // Mạch kiến thức Toán THCS
  selectedKnttLessonIds?: string[]; // Danh sách ID các bài học được chọn trực tiếp từ 8 cuốn SGK Toán KNTT 6-9
  prioritizeGeoGebraDiagrams?: boolean; // Ưu tiên sinh hình vẽ minh họa / đồ thị chuẩn GeoGebra/SVG
  strictKnttTextbookOnly?: boolean; // Bám sát tuyệt đối nguồn SGK Toán KNTT đính kèm
  hasContextData?: boolean; // Ưu tiên bài toán thực tiễn / bảng số liệu / biểu đồ
}

export type CurriculumType = 'Kết nối tri thức với cuộc sống';

export type ExamMode = 'MCQ_ESSAY' | 'MCQ_ONLY' | 'ESSAY_ONLY';

export type PartType = 'PART1' | 'PART2' | 'PART3' | 'PART4';

export type CognitiveLevel = 'REMEMBER' | 'UNDERSTAND' | 'APPLY' | 'ADVANCED';

/**
 * Chuẩn hóa mọi biến thể mức độ nhận thức từ AI / dữ liệu cũ về 4 chuẩn:
 * 'REMEMBER' | 'UNDERSTAND' | 'APPLY' | 'ADVANCED'
 */
export function normalizeCognitiveLevel(level?: CognitiveLevel | string | null): CognitiveLevel {
  if (!level) return 'REMEMBER';
  const raw = String(level).trim().toUpperCase();
  const ascii = raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/Đ/g, 'D')
    .replace(/[^A-Z0-9_\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (
    ascii === 'ADVANCED' ||
    ascii === 'VDC' ||
    ascii.startsWith('VDC_') ||
    ascii.includes('VAN DUNG CAO') ||
    ascii.includes('HIGH APPLY') ||
    ascii.includes('HIGH_APPLY') ||
    ascii.includes('ADVANCED')
  ) {
    return 'ADVANCED';
  }
  if (
    ascii === 'APPLY' ||
    ascii === 'VD' ||
    ascii.startsWith('VD_') ||
    ascii.includes('VAN DUNG') ||
    ascii.includes('APPLY')
  ) {
    return 'APPLY';
  }
  if (
    ascii === 'UNDERSTAND' ||
    ascii === 'TH' ||
    ascii.startsWith('TH_') ||
    ascii.includes('THONG HIEU') ||
    ascii === 'HIEU' ||
    ascii.includes('UNDERSTAND')
  ) {
    return 'UNDERSTAND';
  }
  return 'REMEMBER';
}

export function getCognitiveTag(level?: CognitiveLevel | string, partType?: PartType | string): string {
  const normalized = normalizeCognitiveLevel(level);
  let code = 'NB';
  if (normalized === 'UNDERSTAND') code = 'TH';
  else if (normalized === 'APPLY') code = 'VD';
  else if (normalized === 'ADVANCED') code = 'VDC';

  const isEssay = partType === 'PART4' || partType === 'ESSAY';
  const typeCode = isEssay ? 'TL' : 'TN';
  return `[${code}_${typeCode}]`;
}

export function getCognitiveLabel(level?: CognitiveLevel | string): string {
  const normalized = normalizeCognitiveLevel(level);
  if (normalized === 'UNDERSTAND') return 'Thông hiểu';
  if (normalized === 'APPLY') return 'Vận dụng';
  if (normalized === 'ADVANCED') return 'Vận dụng cao';
  return 'Nhận biết';
}

export interface CognitiveRatio {
  remember: number;     // % Nhận biết (e.g., 40)
  understand: number;   // % Thông hiểu (e.g., 30)
  apply: number;        // % Vận dụng (e.g., 20)
  advanced: number;     // % Vận dụng cao (e.g., 10)
}

export interface EssayQuestionSpec {
  questionNumber: number;           // Số thứ tự câu Tự luận (1, 2, 3...)
  points: number;                   // Điểm số riêng của câu hỏi (bước 0.25đ, vd: 1.5, 2.0)
  subPartsCount: number;            // Số ý của câu hỏi (1 = câu đơn; 2 = a, b; 3 = a, b, c; ...)
  cognitiveLevel?: CognitiveLevel;  // Mức độ nhận thức của câu (NB, TH, VD, VDC)
}

export interface QuestionCounts {
  part1_MCQSingle: number;            // Phần I: Trắc nghiệm 4 lựa chọn
  part1_PointsPerQuestion?: number;   // Điểm mỗi câu Phần I (Mặc định: 0.25đ)
  part2_MCQTrueFalse: number;         // Phần II: Trắc nghiệm Đúng/Sai
  part2_PointsPerQuestion?: number;   // Điểm mỗi câu Phần II (Mặc định: 1.0đ)
  part2_TFStatementsPerQuestion?: number; // Số ý Đúng/Sai mỗi câu trong Phần II (Mặc định: 4 ý)
  part3_MCQShort: number;             // Phần III: Trắc nghiệm Trả lời ngắn
  part3_PointsPerQuestion?: number;   // Lựa chọn điểm mỗi câu trả lời ngắn (0.25, 0.5, 0.75, 1.0...)
  part4_Essay: number;                // Phần IV: Tự luận
  part4_EssayDetails?: EssayQuestionSpec[]; // Cấu hình chi tiết từng câu Tự luận (điểm riêng + số ý + mức độ)
  part4_ApplyCount?: number;          // Số câu Tự luận Vận dụng (VD)
  part4_ApplyPoints?: number;         // Điểm mỗi câu Tự luận Vận dụng (VD)
  part4_AdvancedCount?: number;       // Số câu Tự luận Vận dụng cao (VDC)
  part4_AdvancedPoints?: number;      // Điểm mỗi câu Tự luận Vận dụng cao (VDC)
  part4_PointsPerQuestion?: number;   // Điểm trung bình / mặc định Tự luận
}

export function formatSubPartLabels(subPartsCount: number): string {
  const n = Math.max(1, Math.min(8, Math.round(subPartsCount || 1)));
  if (n === 1) return '1 ý (câu đơn)';
  const letters = Array.from({ length: n }, (_, i) => `${String.fromCharCode(97 + i)})`);
  return `${n} ý (${letters.join(', ')})`;
}

export function distributeScoreToQuarters(totalScore: number, count: number): number[] {
  if (count <= 0) return [];
  const safeTotal = Math.max(0.25 * count, Math.round(totalScore * 4) / 4);
  const totalQuarters = Math.max(count, Math.round(safeTotal * 4));
  const baseQ = Math.floor(totalQuarters / count);
  const remQ = totalQuarters - baseQ * count;
  return Array.from({ length: count }, (_, idx) => {
    // Ưu tiên cộng phần dư vào các câu đầu hoặc câu giữa (giữ số đẹp)
    const extra = idx < remQ ? 1 : 0;
    return Math.round((baseQ + extra) * 0.25 * 100) / 100;
  });
}

/**
 * Điều chỉnh điểm các câu Tự luận về đúng targetTotal theo bước 0.25đ
 * nhưng GIỮ NGUYÊN TỶ LỆ điểm giữa các câu (không chia đều lại nếu giáo viên đã chia khác nhau).
 */
export function scaleScoresToQuarters(weights: number[], targetTotal: number): number[] {
  const count = weights.length;
  if (count <= 0) return [];
  const safeTotal = Math.max(0.25 * count, Math.round(targetTotal * 4) / 4);
  const targetQuarters = Math.max(count, Math.round(safeTotal * 4));

  const cleanWeights = weights.map((w) => (Number.isFinite(w) && w > 0 ? w : 1));
  const weightSum = cleanWeights.reduce((s, w) => s + w, 0);
  if (weightSum <= 0) {
    return distributeScoreToQuarters(safeTotal, count);
  }

  // Nếu tổng hiện tại đã khớp tuyệt đối (sai số <= 0.01), giữ nguyên 100%
  if (Math.abs(weightSum - targetTotal) <= 0.01) {
    return cleanWeights.map((w) => Math.round(w * 100) / 100);
  }

  // Tính số đơn vị 0.25đ theo tỷ lệ lớn nhất (largest remainder method), tối thiểu 1 quarter (0.25đ)/câu
  const exactQuarters = cleanWeights.map((w) => (w / weightSum) * targetQuarters);
  const floors = exactQuarters.map((q) => Math.max(1, Math.floor(q)));
  let diff = targetQuarters - floors.reduce((s, v) => s + v, 0);

  if (diff > 0) {
    const order = exactQuarters
      .map((q, idx) => ({ idx, rem: q - Math.floor(q), weight: cleanWeights[idx] }))
      .sort((a, b) => b.rem - a.rem || b.weight - a.weight);
    for (let i = 0; i < diff; i++) {
      floors[order[i % count].idx] += 1;
    }
  } else if (diff < 0) {
    const order = exactQuarters
      .map((q, idx) => ({ idx, rem: q - Math.floor(q), cur: floors[idx] }))
      .sort((a, b) => a.rem - b.rem || b.cur - a.cur);
    let safety = 0;
    while (diff < 0 && safety < count * 10) {
      for (const item of order) {
        if (diff >= 0) break;
        if (floors[item.idx] > 1) {
          floors[item.idx] -= 1;
          diff += 1;
        }
      }
      safety++;
    }
  }

  return floors.map((q) => Math.round(q * 0.25 * 100) / 100);
}

export function buildDefaultEssayDetails(
  count: number,
  poolScore: number,
  advCount?: number,
  advPts?: number
): EssayQuestionSpec[] {
  if (count <= 0) return [];
  const resolvedAdvCount =
    advCount !== undefined
      ? Math.max(0, Math.min(count, advCount))
      : Math.floor(count / 2);
  const resolvedApplyCount = count - resolvedAdvCount;

  const safePool = Math.max(0.25 * count, Math.round(poolScore * 100) / 100);
  let pointsList: number[] = [];

  if (
    resolvedAdvCount > 0 &&
    resolvedApplyCount > 0 &&
    advPts !== undefined &&
    advPts > 0 &&
    resolvedAdvCount * advPts < safePool
  ) {
    const applyPool = Math.max(0.25 * resolvedApplyCount, safePool - resolvedAdvCount * advPts);
    const applyPtsList = distributeScoreToQuarters(applyPool, resolvedApplyCount);
    const advPtsList = Array.from({ length: resolvedAdvCount }, () => Math.round(advPts * 100) / 100);
    pointsList = [...applyPtsList, ...advPtsList];
  } else {
    pointsList = distributeScoreToQuarters(safePool, count);
  }

  return Array.from({ length: count }, (_, idx) => {
    const isAdv = idx >= resolvedApplyCount;
    const pts = pointsList[idx] ?? 1.0;
    // Mặc định câu 1.5đ trở lên có 2 ý, câu <= 1.0đ có 1 ý (giáo viên tự do chỉnh)
    const defaultSubParts = isAdv ? 1 : pts >= 1.5 ? 2 : 1;
    return {
      questionNumber: idx + 1,
      points: Math.max(0.25, Math.round(pts * 100) / 100),
      subPartsCount: defaultSubParts,
      cognitiveLevel: isAdv ? 'ADVANCED' : 'APPLY',
    };
  });
}

export function syncEssayDetails(
  existing: EssayQuestionSpec[] | undefined,
  newCount: number,
  poolScore: number,
  advCount?: number,
  advPts?: number
): EssayQuestionSpec[] {
  if (newCount <= 0) return [];
  if (!Array.isArray(existing)) {
    return buildDefaultEssayDetails(newCount, poolScore, advCount, advPts);
  }

  const trimmed = existing.slice(0, newCount).map((item, idx) => ({
    questionNumber: idx + 1,
    points: Math.max(0, Math.round((Number(item.points) || 0) * 100) / 100),
    subPartsCount: Math.max(1, Math.min(8, Math.round(Number(item.subPartsCount) || 1))),
    cognitiveLevel: normalizeCognitiveLevel(item.cognitiveLevel || 'APPLY'),
  }));

  if (trimmed.length < newCount) {
    const extraCount = newCount - trimmed.length;
    for (let i = 0; i < extraCount; i++) {
      // Không tự động chia đều quỹ điểm cho câu mới thêm — để điểm = 0 cho giáo viên tự gán
      trimmed.push({
        questionNumber: trimmed.length + 1,
        points: 0,
        subPartsCount: 1,
        cognitiveLevel: 'APPLY',
      });
    }
  }

  return trimmed;
}

export function calculateExamScores(qc: QuestionCounts) {
  const p1Pts = qc.part1_PointsPerQuestion ?? 0.25;
  const p2Pts = qc.part2_PointsPerQuestion ?? 1.0;
  const p2Statements = qc.part2_TFStatementsPerQuestion ?? 4;
  const p2ItemPts = Math.round((p2Pts / p2Statements) * 100) / 100;
  const p3Pts = qc.part3_PointsPerQuestion ?? 0.25;

  const part1Score = (qc.part1_MCQSingle || 0) * p1Pts;
  const part2Score = (qc.part2_MCQTrueFalse || 0) * p2Pts;
  const part3Score = (qc.part3_MCQShort || 0) * p3Pts;
  const mcqTotal = part1Score + part2Score + part3Score;

  const essayTotal = qc.part4_Essay || 0;
  const essayPoolForTen = Math.max(0, Math.round((10.0 - mcqTotal) * 100) / 100);

  let essayDetails: EssayQuestionSpec[] = [];
  let applyCount = 0;
  let advCount = 0;
  let totalAdvScore = 0;
  let remainingForApply = 0;
  let applyPts = 0;
  let advPts = qc.part4_AdvancedPoints ?? 1.0;
  let part4Score = 0;

  if (essayTotal > 0) {
    if (Array.isArray(qc.part4_EssayDetails) && qc.part4_EssayDetails.length > 0) {
      essayDetails = syncEssayDetails(
        qc.part4_EssayDetails,
        essayTotal,
        essayPoolForTen,
        qc.part4_AdvancedCount,
        qc.part4_AdvancedPoints
      );
      part4Score = essayDetails.reduce((s, item) => s + (Number(item.points) || 0), 0);
      const advItems = essayDetails.filter((it) => it.cognitiveLevel === 'ADVANCED');
      const nonAdvItems = essayDetails.filter((it) => it.cognitiveLevel !== 'ADVANCED');
      advCount = advItems.length;
      applyCount = nonAdvItems.length;
      totalAdvScore = advItems.reduce((s, it) => s + (Number(it.points) || 0), 0);
      remainingForApply = nonAdvItems.reduce((s, it) => s + (Number(it.points) || 0), 0);
      applyPts = applyCount > 0 ? Math.round((remainingForApply / applyCount) * 100) / 100 : 0;
      advPts = advCount > 0 ? Math.round((totalAdvScore / advCount) * 100) / 100 : (qc.part4_AdvancedPoints ?? 1.0);
    } else {
      let cApply = qc.part4_ApplyCount;
      let cAdv = qc.part4_AdvancedCount;

      if (cApply === undefined || cAdv === undefined || cApply + cAdv !== essayTotal) {
        cAdv = Math.floor(essayTotal / 2);
        cApply = essayTotal - cAdv;
      }

      applyCount = cApply;
      advCount = cAdv;
      advPts = qc.part4_AdvancedPoints ?? 1.0;
      totalAdvScore = advCount * advPts;
      remainingForApply = Math.max(0, 10.0 - mcqTotal - totalAdvScore);

      if (applyCount > 0) {
        applyPts = Math.round((remainingForApply / applyCount) * 100) / 100;
      }

      part4Score = applyCount * applyPts + totalAdvScore;
      essayDetails = buildDefaultEssayDetails(essayTotal, essayPoolForTen, advCount, advPts);
    }
  }

  const totalScore =
    Math.round(
      (part1Score + part2Score + part3Score + part4Score) * 100
    ) / 100;

  return {
    part1Score: Math.round(part1Score * 100) / 100,
    part2Score: Math.round(part2Score * 100) / 100,
    part3Score: Math.round(part3Score * 100) / 100,
    part4Score: Math.round(part4Score * 100) / 100,
    mcqTotal: Math.round(mcqTotal * 100) / 100,
    essayPoolForTen,
    essayDetails,
    applyCount,
    advCount,
    applyPts,
    advPts,
    totalAdvScore: Math.round(totalAdvScore * 100) / 100,
    remainingForApply: Math.round(remainingForApply * 100) / 100,
    p1Pts,
    p2Pts,
    p2Statements,
    p2ItemPts,
    p3Pts,
    totalScore,
  };
}

export type MatrixInputMode = 'auto' | 'custom' | 'spec';

export interface ExamMetadata {
  schoolName: string;
  departmentName: string;
  subject: SubjectType;
  grade: string;             // Khối 6 -> Khối 9 (THCS)
  className: string;         // e.g. 10A1
  semester: string;          // Học kỳ I, Học kỳ II
  schoolYear: string;        // e.g. 2026 - 2027
  examTitle: string;         // e.g. Kiểm tra Giữa Học kỳ I
  chapterTitle: string;      // Tên chương / Chủ đề / Mạch kiến thức
  durationMinutes: number;   // e.g. 45
  totalPoints: number;       // e.g. 10
  curriculum: CurriculumType;
  examMode: ExamMode;
  questionCounts: QuestionCounts;
  cognitiveRatio: CognitiveRatio;
  codeCount: number;         // Số mã đề (1, 2, 4, 6, 8, 10, 20, 50, 100)
  multiCodeMode?: 'shuffle' | 'distinct'; // 'shuffle': Đảo thứ tự câu & đáp án; 'distinct': Sinh câu hỏi khác nhau cho từng mã đề
  subjectConfig?: SubjectConfig; // Cấu hình chi tiết đặc thù môn học
  referenceContext?: string; // Giới hạn kiến thức / Mô tả nội dung bài học chi tiết từ SGK
  referenceImages?: string[]; // Danh sách ảnh đính kèm (SGK, trang sách, ảnh mục lục, v.v...)
  customMatrixContext?: string; // Nội dung ma trận có sẵn do giáo viên cung cấp (dạng text, bảng, copy từ Word/Excel)
  customMatrixImages?: string[]; // Ảnh chụp khung ma trận có sẵn do tổ bộ môn phê duyệt
  matrixInputMode?: MatrixInputMode; // Chế độ: 'auto' (Tự động), 'custom' (Khung ma trận có sẵn), 'spec' (Bám sát Bảng đặc tả chi tiết)
  customSpecContext?: string; // Nội dung Bảng đặc tả chi tiết có sẵn do giáo viên cung cấp (YCCĐ, mức độ, số câu, điểm số)
  customSpecImages?: string[]; // Ảnh chụp Bảng đặc tả chi tiết có sẵn do tổ bộ môn phê duyệt
  matrixOutputFormat?: 'cv7991' | 'classic' | 'both'; // Định dạng ma trận & bảng đặc tả xuất ra (Mặc định: 'cv7991' - Chuẩn Công văn 7991/BGDĐT)
  onlineExamCode?: string;   // Mã đề thi trực tuyến (nếu đã xuất bản)
}

export interface MCQOption {
  key: 'A' | 'B' | 'C' | 'D';
  content: string;
}

export interface TrueFalseStatement {
  key: 'a' | 'b' | 'c' | 'd';
  content: string;
  isCorrect: boolean;
}

export interface RubricItem {
  criteria: string;
  points: number;
  description: string;
}

export interface Question {
  id: string;
  baseQuestionId?: string; // ID gốc liên kết câu hỏi xuyên suốt các mã đề xáo trộn (101, 102, 103...)
  partType: PartType;
  partTitle: string;
  number: number;
  content: string;
  cognitiveLevel: CognitiveLevel;
  points: number;
  topic: string;
  competency?: string; // Tên năng lực đặc thù môn học đầy đủ (e.g. Năng lực tư duy và lập luận toán học)
  competencyCode?: string; // Ký hiệu viết tắt năng lực đặc thù (e.g. NL TDLL, NL MHH, NL NTHH,...)
  
  // Dành cho Phần I (TN Nhiều lựa chọn)
  options?: MCQOption[];
  correctOption?: 'A' | 'B' | 'C' | 'D' | string;
  
  // Dành cho Phần II (TN Đúng/Sai)
  trueFalseStatements?: TrueFalseStatement[];
  
  // Dành cho Phần III (TN Trả lời ngắn)
  shortAnswer?: string;
  
  // Dành cho Phần IV (Tự luận)
  essayAnswerGuide?: string;
  rubric?: RubricItem[];
  
  // Giải thích chi tiết & Sơ đồ hình vẽ / đồ thị / GeoGebra
  explanation?: string;
  svgDiagram?: string;
  solutionDiagramSvg?: string;
  geogebraCommands?: string;
  solutionGeogebraCommands?: string;
}

export interface CognitiveBreakdown {
  remember: number | string;
  understand: number | string;
  apply: number | string;
  advanced?: number | string;
}

export interface MatrixRow {
  stt: number;
  topic: string;             // Mạch nội dung / Chủ đề
  subTopic: string;          // Đơn vị kiến thức
  part1: CognitiveBreakdown; // Nhiều lựa chọn: Biết, Hiểu, Vận dụng (số câu hoặc nhãn câu như "1, 2")
  part2: CognitiveBreakdown; // Đúng/Sai: Biết, Hiểu, Vận dụng (số lệnh hỏi hoặc nhãn câu như "13a, 13b")
  part3: CognitiveBreakdown; // Trả lời ngắn: Biết, Hiểu, Vận dụng (số câu hoặc nhãn câu như "15a")
  part4: CognitiveBreakdown; // Tự luận: Biết, Hiểu, Vận dụng (số câu hoặc nhãn câu như "16a, 17")
  totalRemember?: number;    // Tổng Biết
  totalUnderstand?: number;  // Tổng Hiểu
  totalApply?: number;       // Tổng Vận dụng
  totalQuestions: number;
  totalPoints: number;
  percentage: number;
}

export interface SpecRow {
  stt: number;
  topic: string;
  subTopic: string;
  requirements: string;      // Yêu cầu cần đạt (YCCĐ)
  part1: CognitiveBreakdown;
  part2: CognitiveBreakdown;
  part3: CognitiveBreakdown;
  part4: CognitiveBreakdown;
  totalPoints: number;
}

export interface CodeExam {
  code: string;
  questions: Question[];
}

export interface Part1Answer {
  questionNumber: number;
  correctOption: string;
  points: number;
}

export interface Part2Answer {
  questionNumber: number;
  statements: { key: string; isCorrect: boolean }[];
  points: number;
}

export interface Part3Answer {
  questionNumber: number;
  shortAnswer: string;
  points: number;
}

export interface Part4Answer {
  questionNumber: number;
  essayAnswerGuide: string;
  points: number;
  rubric?: RubricItem[];
}

export interface ExamAnswerKey {
  code: string;
  part1Answers: Part1Answer[];
  part2Answers: Part2Answer[];
  part3Answers: Part3Answer[];
  part4Answers: Part4Answer[];
}

export interface ExamPackage {
  id: string;
  createdAt: string;
  createdBy?: string;
  metadata: ExamMetadata;
  matrix: MatrixRow[];
  specification: SpecRow[];
  exams: CodeExam[];
  answerKeys: ExamAnswerKey[];
}

export interface QuestionBankItem extends Question {
  subject: SubjectType;
  grade: string;
  chapter: string;
  curriculum: CurriculumType;
  createdDate: string;
  sourceExamId?: string;
  sourceExamTitle?: string;
  examTitle?: string;
}

export type ReasoningLevel = 'XHIGH' | 'HIGH' | 'MEDIUM' | 'LOW';

export interface AppSettings {
  defaultSchoolName: string;
  defaultDepartmentName: string;
  defaultTeacherName: string;
  customApiKey?: string;
  selectedModel?: string;
  reasoningLevel?: ReasoningLevel; // Mức độ suy luận ưu tiên (XHIGH / HIGH / MEDIUM / LOW)
  theme: 'light' | 'dark';
  saveExamHistory: boolean;
  autoSaveToBank: boolean;
  includeAuthorHeaderDocx?: boolean; // Tự động chèn thông tin tác giả vào Header file Word (.docx)
  knttDriveLinks?: Record<string, string>; // Link Google Drive cho 8 cuốn SGK Toán KNTT (Lớp 6-9)
}

/**
 * Lấy thống kê chi tiết Số câu / Dạng câu (TN, Đ/S, TLN, TL) kèm danh sách số thứ tự câu hỏi cho Bảng đặc tả
 */
export function getSpecRowQuestionDetails(
  row: SpecRow,
  rowIdx: number,
  allRows: SpecRow[],
  questions: Question[] = []
): string[] {
  const parts: Array<{
    key: 'part1' | 'part2' | 'part3' | 'part4';
    partType: 'PART1' | 'PART2' | 'PART3' | 'PART4';
    label: string;
  }> = [
    { key: 'part1', partType: 'PART1', label: 'TN' },
    { key: 'part2', partType: 'PART2', label: 'Đ/S' },
    { key: 'part3', partType: 'PART3', label: 'TLN' },
    { key: 'part4', partType: 'PART4', label: 'TL' },
  ];

  const result: string[] = [];

  parts.forEach(({ key, partType, label }) => {
    const cognitiveBreakdown = row[key];
    if (!cognitiveBreakdown) return;

    const count =
      Number(cognitiveBreakdown.remember || 0) +
      Number(cognitiveBreakdown.understand || 0) +
      Number(cognitiveBreakdown.apply || 0) +
      Number(cognitiveBreakdown.advanced || 0);

    if (count <= 0) return;

    // Lấy tất cả các câu hỏi thuộc partType này trong bài thi
    const partQuestions = questions.filter((q) => q.partType === partType);

    let nums: number[] = [];

    // 1. Thử lọc theo topic / subTopic nếu có
    if (partQuestions.length > 0 && (row.topic || row.subTopic)) {
      const rowTopicClean = (row.topic || '').trim().toLowerCase();
      const rowSubClean = (row.subTopic || '').trim().toLowerCase();

      const matchedQs = partQuestions.filter((q) => {
        if (!q.topic) return false;
        const qTopicClean = q.topic.trim().toLowerCase();
        return (
          (rowTopicClean && (qTopicClean.includes(rowTopicClean) || rowTopicClean.includes(qTopicClean))) ||
          (rowSubClean && (qTopicClean.includes(rowSubClean) || rowSubClean.includes(qTopicClean)))
        );
      });

      if (matchedQs.length > 0) {
        nums = matchedQs.map((q) => q.number);
      }
    }

    // 2. Nếu không khớp bằng string topic, dùng phân bổ thứ tự (Sequential range)
    if (nums.length === 0) {
      let startIndex = 0;
      for (let i = 0; i < rowIdx; i++) {
        const prevBk = allRows[i]?.[key];
        if (prevBk) {
          startIndex +=
            Number(prevBk.remember || 0) +
            Number(prevBk.understand || 0) +
            Number(prevBk.apply || 0) +
            Number(prevBk.advanced || 0);
        }
      }

      if (partQuestions.length >= startIndex + count) {
        nums = partQuestions.slice(startIndex, startIndex + count).map((q) => q.number);
      } else {
        nums = Array.from({ length: count }, (_, i) => startIndex + 1 + i);
      }
    }

    const numsStr = nums.length > 0 ? ` (${nums.join(', ')})` : '';
    result.push(`${label}: ${count} câu${numsStr}`);
  });

  return result;
}

export interface StudentItem {
  id: string;
  classId: string;
  className: string;
  sbd: string;
  name: string;
  gender?: string;
  dob?: string;
  notes?: string;
  createdAt?: string;
  orderIndex?: number;
}

export interface ClassItem {
  id: string;
  name: string;
  grade: string;
  schoolYear: string;
  teacherName?: string;
  notes?: string;
  studentCount?: number;
  createdAt?: string;
}

export function extractGradeNumber(str?: string | null): string | null {
  if (!str) return null;
  const s = String(str).trim();
  
  // 1. Explicit keyword matching: "Khối 7", "Khoi 7", "Lớp 7", "Lop 7", "K7", "Grade 7"
  const keywordMatch = s.match(/(?:khối|khoi|lớp|lop|grade|class|k)\s*(\d{1,2})/i);
  if (keywordMatch && keywordMatch[1]) {
    const n = parseInt(keywordMatch[1], 10);
    if (n >= 1 && n <= 12) return String(n);
  }
  
  // 2. Class name starting with number: "7A", "7A1", "7/1", "10A3", "12B", "9/2", "9A"
  const leadingMatch = s.match(/^(\d{1,2})/);
  if (leadingMatch && leadingMatch[1]) {
    const n = parseInt(leadingMatch[1], 10);
    if (n >= 1 && n <= 12) return String(n);
  }
  
  // 3. Word boundary number: "10", "11", "12", "6", "7", "8", "9"
  const boundaryMatch = s.match(/\b(12|11|10|[1-9])\b/);
  if (boundaryMatch && boundaryMatch[1]) {
    return boundaryMatch[1];
  }

  // 4. Any number between 1 and 12
  const anyMatch = s.match(/(12|11|10|[1-9])/);
  return anyMatch ? anyMatch[1] : null;
}

export function matchGrade(examGrade?: string | null, classGradeOrName?: string | null): boolean {
  if (!examGrade || !classGradeOrName) return true;
  const g1 = extractGradeNumber(examGrade);
  const g2 = extractGradeNumber(classGradeOrName);
  if (g1 && g2) {
    return g1 === g2;
  }
  return examGrade.trim().toLowerCase() === classGradeOrName.trim().toLowerCase();
}

export function normalizeClassName(str?: string | null): string {
  if (!str) return '';
  return str
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/^(lớp|lop|class|khối|khoi)\s*/gi, '')
    .replace(/[^a-z0-9]/gi, '');
}

export function validateStudentEligibility(
  exam: { grade?: string; allowedClasses?: string[] },
  student: { name: string; className: string; classId?: string; grade?: string },
  systemClasses: Array<{ id: string; name: string; grade?: string }> = []
): { allowed: boolean; reason?: string } {
  const studentClassName = (student.className || '').trim();
  const studentNorm = normalizeClassName(studentClassName);

  // 1. Check allowedClasses whitelist if specified on exam
  if (exam.allowedClasses && Array.isArray(exam.allowedClasses) && exam.allowedClasses.length > 0) {
    const isAllowed = exam.allowedClasses.some((c) => {
      const cNorm = normalizeClassName(c);
      return (
        cNorm === studentNorm ||
        c === student.classId ||
        c === studentClassName
      );
    });

    if (!isAllowed) {
      return {
        allowed: false,
        reason: `Cảnh báo: Học sinh "${student.name}" (Lớp ${studentClassName}) không thuộc danh sách lớp được phân công làm đề thi này (${exam.allowedClasses.join(', ')}). Vui lòng kiểm tra lại thông tin!`,
      };
    }
  }

  // 2. Check Grade Compatibility (e.g. Grade 7 Exam vs Grade 9 Student)
  const examGradeNum = extractGradeNumber(exam.grade);
  if (examGradeNum) {
    // Determine student's grade number from class object or class name or student.grade
    let studentGradeNum = extractGradeNumber(student.grade);
    
    if (!studentGradeNum && (student.classId || studentNorm) && systemClasses.length > 0) {
      const linkedClass = systemClasses.find(
        (c) => c.id === student.classId || normalizeClassName(c.name) === studentNorm
      );
      if (linkedClass) {
        studentGradeNum = extractGradeNumber(linkedClass.grade) || extractGradeNumber(linkedClass.name);
      }
    }

    if (!studentGradeNum) {
      studentGradeNum = extractGradeNumber(studentClassName);
    }

    if (studentGradeNum && studentGradeNum !== examGradeNum) {
      return {
        allowed: false,
        reason: `Cảnh báo: Đề thi này dành riêng cho học sinh Khối ${examGradeNum} (${exam.grade || ''}). Học sinh thuộc Khối ${studentGradeNum} (Lớp ${studentClassName}) không được phép tham gia bài thi này!`,
      };
    }
  }

  return { allowed: true };
}

