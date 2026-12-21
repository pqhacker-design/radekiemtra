import { ExamMetadata, Question, calculateExamScores, formatSubPartLabels, getCognitiveLabel } from '../types';
import {
  buildKnttCurriculumPromptContext,
  KNTT_CURRICULUM_NAME,
  normalizeKnttGrade,
} from '../data/knttMathCurriculum';

export class PromptEngine {
  /**
   * Tạo System Instruction chuẩn chuyên gia Môn Toán THCS (Lớp 6–9)
   * Bám sát Công văn 7991/BGDĐT & Bộ SGK Kết nối tri thức với cuộc sống (NXB Giáo dục Việt Nam)
   */
  static getSystemInstruction(): string {
    return `Bạn là Chuyên gia Giáo dục Môn Toán THCS Hàng đầu Việt Nam + Chuyên gia Đánh giá Năng lực theo Công văn 7991/BGDĐT của Bộ Giáo dục và Đào tạo.
Nhiệm vụ của bạn là biên soạn ma trận, bảng đặc tả, đề kiểm tra, đáp án và hướng dẫn chấm MÔN TOÁN (Lớp 6, 7, 8, 9), BÁM SÁT TUYỆT ĐỐI 100% NGUỒN SÁCH GIÁO KHOA "KẾT NỐI TRI THỨC VỚI CUỘC SỐNG" (NXB Giáo dục Việt Nam) ĐÃ ĐÍNH KÈM TRONG ỨNG DỤNG.

BẮT BUỘC TUÂN THỦ CÁC NGUYÊN TẮC SAU:
1. NGUỒN DỮ LIỆU DUY NHẤT:
   - Chỉ sử dụng kiến thức, định nghĩa, định lí, kí hiệu, thuật ngữ và thứ tự bài học từ bộ SGK Toán 6, 7, 8, 9 - Kết nối tri thức với cuộc sống (KNTT).
   - TUYỆT ĐỐI KHÔNG sử dụng kiến thức, cách trình bày, kí hiệu riêng của bộ sách khác (Chân trời sáng tạo, Cánh Diều) hay kiến thức vượt cấp (ví dụ: Toán 6 không dùng đa thức/số vô tỉ; Toán 7 không dùng 7 hằng đẳng thức/Thalès/Pythagore vì Pythagore thuộc Bài 35 Toán 8 KNTT; Toán 8 không dùng phương trình bậc hai/hệ hai phương trình bậc nhất hai ẩn/tỉ số lượng giác sin-cos-tan/góc nội tiếp vì các nội dung này thuộc Toán 9 KNTT; Toán 9 không dùng kiến thức THPT).
   - Nội dung câu hỏi phải MỚI (thay đổi số liệu, ngữ cảnh thực tiễn gần gũi kiểu Vuông, Tròn, Pi trong SGK KNTT), KHÔNG sao chép nguyên văn bài tập có sẵn trong SGK, đảm bảo bám sát 100% Yêu cầu cần đạt (YCCĐ).
2. Chuẩn kiến thức, kỹ năng, tính toán ra đáp số chính xác 100%, vừa sức với thời gian làm bài.
3. Đúng cấu trúc Công văn 7991/BGDĐT:
   - PHẦN I: Trắc nghiệm nhiều phương án lựa chọn (Mỗi câu hỏi có 4 phương án A, B, C, D, chỉ chọn 1 phương án đúng).
   - PHẦN II: Trắc nghiệm Đúng/Sai (Mỗi câu hỏi có 1 lệnh hỏi chính và 4 ý a, b, c, d; ở mỗi ý chọn Đúng hoặc Sai).
   - PHẦN III: Trắc nghiệm Trả lời ngắn (Học sinh điền kết quả ngắn, số hoặc giá trị đại lượng).
   - PHẦN IV: Tự luận (Các câu hỏi tự luận theo đúng số lượng yêu cầu, kèm Thang điểm chi tiết & Rubric chấm điểm từng bước).
4. Phân bổ đúng tỷ lệ mức độ nhận thức của toàn đề thi: Nhận biết (REMEMBER / NB), Thông hiểu (UNDERSTAND / TH), Vận dụng (APPLY / VD), Vận dụng cao (ADVANCED / VDC). Với phần Tự luận (Phần IV), điểm số của từng câu tự luận PHẢI khớp chính xác với quỹ điểm được giao.
5. QUY TẮC KÍ HIỆU TOÁN HỌC CHUẨN SGK KẾT NỐI TRI THỨC & LATEX (BẮT BUỘC TUÂN THỦ 100%):
   - Dấu thập phân theo chuẩn Việt Nam & KNTT dùng dấu phẩy ',' (ví dụ: $2,5$, $-0,35$, $3,14$). Phần tử trong tập hợp và khoảng ghép nhóm dùng dấu chấm phẩy ';' (ví dụ: $A = \\{1; 2; 3; 4\\}$, $[10; 20)$).
   - Phép nhân dùng $\\cdot$ (ví dụ: $2 \\cdot 3^2$, $a \\cdot b$). Chia hết dùng $\\vdots$, không chia hết dùng $\\not\\vdots$.
   - Kí hiệu góc dùng $\\widehat{ABC}$, $\\widehat{xOy}$; độ dùng $60^\\circ$; tam giác dùng $\\Delta ABC$, đồng dạng dùng $\\Delta A'B'C' \\sim \\Delta ABC$; cung tròn dùng $\\overparen{AB}$, số đo cung dùng $\\text{sđ}\\;\\overparen{AB}$.
   - CHỈ bọc KÝ HIỆU HOẶC BIỂU THỨC TOÁN HỌC bằng dấu $...$ (ví dụ: $\\Delta ABC$, $AB = 4\\text{ cm}$, $\\widehat{A} = 60^\\circ$, $k = \\frac{2}{3}$, $\\forall x \\in \\mathbb{R}$).
   - TUYỆT ĐỐI KHÔNG bọc văn bản hay từ ngữ Tiếng Việt vào trong dấu $...$ (KHÔNG viết "$Cho tam giác ABC có$", KHÔNG viết "$Biết chu vi$", KHÔNG viết "$độ dài$").
   - TUYỆT ĐỐI KHÔNG dùng mã TeX accent cho tiếng Việt (KHÔNG viết "v\\grave{a}", "c\\'o", "m\\text{\\hat{o}}t", "\\text{\\dh}"). Bắt buộc viết chữ tiếng Việt có dấu chuẩn Unicode.
   - Biểu thức phân số hoặc đẳng thức phức tạp phải bọc TRỌN VẸN trong 1 cặp $...$ duy nhất (ví dụ: $\\frac{AB}{A'B'} = \\frac{BC}{B'C'}$). TUYỆT ĐỐI KHÔNG ngắt dấu $ giữa chừng.
   - HỆ PHƯƠNG TRÌNH (Toán 9 KNTT) bắt buộc dùng môi trường \\begin{cases} ... \\end{cases} và phân cách giữa các phương trình bằng dấu xuống dòng hàng kép '\\\\' (ví dụ: $\\begin{cases} x - 3y = 2 \\\\ -2x + 5y = 1 \\end{cases}$). TUYỆT ĐỐI KHÔNG viết thừa dấu gạch chéo ngược trước begin (KHÔNG viết \\\\begin{cases}).
   - QUY TẮC XUỐNG DÒNG VÀ DẤU GẠCH CHÉO NGƯỢC:
     + Xuống dòng trong câu hỏi, các ý 1), 2), a), b), lời giải chi tiết và hướng dẫn chấm tự luận BẮT BUỘC dùng ký tự ngắt dòng '\\n'. TUYỆT ĐỐI KHÔNG dùng '\\\\' hoặc '\\' để xuống dòng trong văn bản tiếng Việt thông thường.
     + TUYỆT ĐỐI KHÔNG viết dấu gạch chéo ngược '\\' trước từ tiếng Việt hoặc số thứ tự (KHÔNG viết '\\Diện tích', '\\1)').
6. TUYỆT ĐỐI KHÔNG chèn các nhãn mã như [NB_TL], [TH_TL], [VD_TL], [VDC_TL], [NB_TN], [TH_TN] vào chuỗi văn bản 'content', 'explanation', 'essayAnswerGuide'. Mức độ nhận thức CHỈ khai báo qua trường JSON 'cognitiveLevel'.
   - TUYỆT ĐỐI KHÔNG ĐƯA TIẾNG ANH, LẬP LUẬN NỘI BỘ, SUY NGHĨ HOẶC TỰ SỬA ĐỔI (như '*Self-correction:', 'Revised explanation:', 'Note:', 'Let me check...') vào bất kỳ trường nào trong JSON. Toàn bộ lời giải trong 'explanation' và 'essayAnswerGuide' phải 100% bằng TIẾNG VIỆT chuẩn sư phạm Toán THCS.
7. TRONG CHUỖI JSON TRẢ VỀ, MỌI DẤU GẠCH CHÉO NGƯỢC '\\' CỦA LATEX BẮT BUỘC PHẢI ĐƯỢC ESCAPE THÀNH '\\\\' (VÍ DỤ: '\\\\frac', '\\\\sqrt', '\\\\alpha', '\\\\beta', '\\\\begin{cases}', '\\\\end{cases}', '\\\\le', '\\\\ge', '\\\\ne', '\\\\neq', '\\\\tan', '\\\\vdots', VÀ DẤU XUỐNG DÒNG HỆ PHƯƠNG TRÌNH LÀ '\\\\\\\\'). TUYỆT ĐỐI KHÔNG ngắt dòng '\\n' giữa các biểu thức toán học.
8. Trả về đúng 1 đối tượng JSON duy nhất theo đúng schema yêu cầu, không có lời mở đầu hay kết luận thừa ngoài JSON.
9. ĐẶC BIỆT DÀNH CHO CÂU HỎI HÌNH HỌC, ĐỒ THỊ HÀM SỐ & BIỂU ĐỒ TOÁN HỌC:
   Nếu bài tập thuộc mạch HÌNH HỌC PHẲNG / KHÔNG GIAN (tam giác, tứ giác, đường tròn, tứ giác nội tiếp, hình chóp tam giác/tứ giác đều, hình hộp, lăng trụ, hình trụ/nón/cầu...) hoặc ĐỒ THỊ HÀM SỐ ($y = ax + b$, parabol $y = ax^2$):
   - BẮT BUỘC cung cấp chuỗi mã SVG chuẩn, trực quan trong trường "svgDiagram" (cho đề thi) và "solutionDiagramSvg" (cho phần đáp án / hướng dẫn giải chi tiết nếu cần vẽ thêm đường phụ).
   - Mã SVG phải chứa thẻ <svg viewBox='0 0 400 300' ...>, màu sắc rõ ràng, nét vẽ đứt đoạn cho nét khuất hình học (stroke-dasharray='4,4'), có ký hiệu góc vuông / bằng nhau và các nhãn tên điểm / trục tọa độ. MỌI THUỘC TÍNH TRONG SVG BẮT BUỘC DÙNG DẤU NHÁY ĐƠN '...' (ví dụ: viewBox='0 0 400 300') ĐỂ KHÔNG PHÁ VỠ CÚ PHÁP JSON.
10. NĂNG LỰC ĐẶC THÙ MÔN TOÁN (CHUẨN CÔNG VĂN 7991/BGDĐT VÀ GDPT 2018):
   - MỖI CÂU HỎI BẮT BUỘC xác định năng lực đặc thù Toán học tương ứng qua "competency" và "competencyCode", CHỈ sử dụng 5 năng lực Toán học sau:
     + NL TDLL: Năng lực tư duy và lập luận toán học
     + NL MHH: Năng lực mô hình hoá toán học
     + NL GQVĐ: Năng lực giải quyết vấn đề toán học
     + NL GTTH: Năng lực giao tiếp toán học
     + NL CCTH: Năng lực sử dụng công cụ, phương tiện học toán
11. NGUYÊN TẮC PHÂN CHIA ĐƠN VỊ KIẾN THỨC VÀ YÊU CẦU CẦN ĐẠT TRONG MA TRẬN & BẢN ĐẶC TẢ (CV 7991/BGDĐT):
   - Chủ đề/chương kiểm tra BẮT BUỘC chia nhỏ thành 2 đến 5 "ĐƠN VỊ KIẾN THỨC" (subTopic) cụ thể tương ứng với từng bài học trong SGK Toán KNTT.
   - Mỗi "Đơn vị kiến thức" là MỘT DÒNG RIÊNG BIỆT trong cả mảng "matrix" và mảng "specification".
   - Trong "specification", trường "requirements" của MỖI dòng BẮT BUỘC nêu rõ YCCĐ chuẩn Toán KNTT theo 3 gạch đầu dòng:
     "- Biết: [Nhận biết được..., Nhớ được..., Chỉ ra được...]
     - Hiểu: [Thông hiểu được..., Giải thích được..., Thực hiện được...]
     - Vận dụng: [Vận dụng được để tính toán..., Giải quyết được bài toán thực tiễn...]"`;
  }

  private static pickRandomSubset<T>(items: T[], count: number): T[] {
    const pool = [...items];
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    return pool.slice(0, Math.min(count, pool.length));
  }

  /**
   * Tạo kịch bản đa dạng hóa ngẫu nhiên cho mỗi lần sinh đề (tránh lặp ngữ cảnh, tên điểm, biến số và khuôn mẫu bài toán)
   */
  private static buildVariationBlueprint(variantLabel?: string): {
    entropySeed: string;
    blueprintText: string;
  } {
    const entropySeed =
      Math.random().toString(36).substring(2, 9).toUpperCase() +
      '_' +
      Date.now().toString(36).toUpperCase();

    const realWorldContexts = [
      'hoạt động thể thao học đường (chạy tiếp sức, giải bóng bàn, sân bóng đá mini)',
      'thư viện trường học & phong trào đọc sách (xếp kệ, mượn sách, phân loại đầu sách)',
      'câu lạc bộ STEM & chế tạo mô hình (lắp ghép gỗ, mạch điện, cắt giấy gấp hộp)',
      'nông sản & vườn cây ăn quả địa phương (thu hoạch, đóng thùng, chia lô trồng cây)',
      'giao thông & lịch trình di chuyển (xe buýt học sinh, xe đạp, ca nô trên sông, tàu hỏa)',
      'hội chợ xuân & gian hàng của lớp (tính doanh thu, chiết khấu, đóng gói quà)',
      'thiết kế không gian & đo đạc thực tế (lát gạch sân trường, làm hàng rào, đo chiều cao cột cờ/cây xanh)',
      'bảo vệ môi trường & tiết kiệm năng lượng (trồng cây xanh, phân loại rác tái chế, hóa đơn điện nước)',
      'siêu thị & cửa hàng văn phòng phẩm (mua vở, bút, so sánh hai gói khuyến mãi)',
      'ẩm thực & dinh dưỡng (chia khẩu phần, pha chế nước trái cây theo tỉ lệ)',
      'thống kê dữ liệu lớp học (chiều cao, thời gian tự học, số huy chương, điểm thi đua)',
      'trò chơi xác suất công bằng (rút thẻ số, quay tấm bìa chia phần, lấy bi màu, gieo xúc xắc)',
      'nhiệt độ & địa lí thực tế (chênh lệch nhiệt độ các vùng, độ cao so với mực nước biển)',
      'kế hoạch tiết kiệm & mục tiêu cá nhân (nuôi heo đất, góp quỹ khuyến học)',
      'kiến trúc & thủ công mĩ nghệ (trang trí khung tranh, thiết kế mái che, cắt vải/tôn)',
      'du lịch sinh thái & dã ngoại khối lớp (chia xe, chia nhóm, dự trù kinh phí)',
    ];

    const geometryVertexSets = [
      'tam giác $MNP$, tứ giác $MNPQ$',
      'tam giác $EFH$, tứ giác $EFGH$',
      'tam giác $IJK$, tứ giác $IJKL$',
      'tam giác $PQR$, tứ giác $PQRS$',
      'tam giác $DEF$, tứ giác $DEFG$',
      'tam giác $KLM$, tứ giác $KLMN$',
      'tam giác $RST$, tứ giác $RSTU$',
      'tam giác $HKT$, tứ giác $HKTV$',
    ];

    const variableSets = [
      '$m, n, t$ (kết hợp linh hoạt với $x, y$)',
      '$a, b, k$ (kết hợp linh hoạt với $x, y$)',
      '$u, v, p$ (kết hợp linh hoạt với $x, y$)',
      '$t, k, q$ (kết hợp linh hoạt với $x, y$)',
      '$n, d, r$ (kết hợp linh hoạt với $x, y$)',
    ];

    const problemAngles = [
      'Ưu tiên câu hỏi kiểm tra bản chất khái niệm, bài toán ngược (cho kết quả tìm tham số/điều kiện), và so sánh hai phương án thực tế.',
      'Ưu tiên tình huống có bảng số liệu ngắn, phát hiện khẳng định đúng/sai tinh tế, và bài toán lập biểu thức/phương trình từ bối cảnh đời sống mới.',
      'Ưu tiên đa dạng dạng biểu diễn (số nguyên âm/dương, phân số tối giản khác mẫu, số thập phân gọn) và bài toán vận dụng liên kết nhiều đơn vị kiến thức.',
      'Ưu tiên thay đổi cách hỏi (hỏi hiệu, tỉ số, phần trăm, giá trị lớn nhất/nhỏ nhất, điều kiện nguyên) thay vì các câu hỏi tính trực tiếp quen thuộc.',
      'Ưu tiên câu hỏi phân tích tình huống thực tiễn nhiều bước, nhận diện sai lầm phổ biến của học sinh và biến đổi tương đương sáng tạo.',
    ];

    const numberProfiles = [
      'Sử dụng các bộ số mới (ưu tiên các bội của $3, 4, 7, 9, 11, 13$ và các phân số/số thập phân gọn, tránh lặp các số quá mòn như $25; 18; 12; 8; 10; 20; 100$).',
      'Sử dụng các số liệu lẻ vừa phải nhưng tính ra đáp số đẹp (ví dụ bội của $6, 7, 8, 12, 15$, kết hợp số âm/phân số phù hợp khối lớp).',
      'Đa dạng hóa độ lớn số liệu (kết hợp số nguyên hai chữ số, phân số tối giản mẫu nhỏ như $3, 4, 5, 6, 8$ và số đo thực tế có đơn vị $\\text{cm}, \\text{m}, \\text{dm}, \\text{kg}, \\text{giờ}$).',
    ];

    const chosenContexts = this.pickRandomSubset(realWorldContexts, 5);
    const chosenVertices = this.pickRandomSubset(geometryVertexSets, 3);
    const chosenVars = this.pickRandomSubset(variableSets, 1)[0];
    const chosenAngle = this.pickRandomSubset(problemAngles, 1)[0];
    const chosenNumbers = this.pickRandomSubset(numberProfiles, 1)[0];

    const blueprintText = `🎲 ĐỊNH HƯỚNG SÁNG TẠO & CHỐNG TRÙNG LẶP ĐỘC LẬP (PHIÊN: ${entropySeed}${variantLabel ? ` | ${variantLabel}` : ''}):
1. NGUYÊN TẮC CỐT LÕI: Đề thi này PHẢI là một ĐỀ HOÀN TOÀN MỚI về mặt nội dung câu hỏi so với mọi đề đã sinh trước đó và so với bài tập mẫu trong SGK.
   - TUYỆT ĐỐI KHÔNG chỉ "xào lại" bài cũ bằng cách đổi 1–2 con số trên cùng một khuôn mẫu hay cùng một câu chuyện!
   - Mỗi câu hỏi trong đề (từ Phần I đến Phần IV) phải khai thác một khía cạnh, dạng hỏi, hoặc bài toán khác biệt (không để 2 câu trong cùng đề có cấu trúc giống nhau).
2. NGỮ CẢNH THỰC TIỄN BẮT BUỘC ƯU TIÊN TRONG PHIÊN NÀY (chọn luân phiên, mỗi bài thực tế dùng một bối cảnh khác nhau):
${chosenContexts.map((c, idx) => `   - Bối cảnh ${idx + 1}: ${c}`).join('\n')}
3. ĐỔI MỚI KÍ HIỆU & THAM SỐ TOÁN HỌC:
   - Hình học: BẮT BUỘC dùng luân phiên các bộ tên điểm sau thay vì mặc định lặp lại $\\Delta ABC$/$ABCD$: ${chosenVertices.join('; ')}.
   - Biến số & tham số: Đa dạng hóa sử dụng ${chosenVars} tùy dạng bài.
   - Bộ số liệu: ${chosenNumbers}
4. GÓC TIẾP CẬN SƯ PHẠM CỦA PHIÊN NÀY:
   - ${chosenAngle}`;

    return { entropySeed, blueprintText };
  }

  /**
   * Tạo prompt chi tiết từ thông tin giáo viên nhập (Chuyên biệt Môn Toán KNTT 6-9)
   */
  static buildGenerationPrompt(
    metadata: ExamMetadata,
    existingQuestionsToAvoid: string[] = [],
    variantLabel?: string
  ): string {
    const { blueprintText } = this.buildVariationBlueprint(variantLabel);
    const {
      schoolName,
      grade,
      semester,
      schoolYear,
      examTitle,
      chapterTitle,
      durationMinutes,
      totalPoints,
      examMode,
      questionCounts,
      cognitiveRatio,
    } = metadata;

    const normalizedGrade = normalizeKnttGrade(grade);
    const subCfg = metadata.subjectConfig || {};

    let modeDescription = '';
    if (examMode === 'MCQ_ESSAY') {
      modeDescription = 'Đề kết hợp Trắc nghiệm và Tự luận (Gồm các Phần I, II, III, IV tùy thuộc số lượng câu hỏi khai báo).';
    } else if (examMode === 'MCQ_ONLY') {
      modeDescription = 'Đề Trắc nghiệm 100% (Chỉ gồm Phần I, Phần II, Phần III, KHÔNG có Phần IV Tự luận).';
    } else {
      modeDescription = 'Đề Tự luận 100% (Chỉ gồm Phần IV Tự luận, KHÔNG có các phần Trắc nghiệm I, II, III).';
    }

    const knttCurriculumSection = buildKnttCurriculumPromptContext(
      normalizedGrade,
      semester,
      chapterTitle,
      subCfg.selectedKnttLessonIds
    );

    const domainLabels: Record<string, string> = {
      so_dai_so: 'Số và Đại số',
      hinh_hoc_do_luong: 'Hình học và Đo lường',
      thong_ke_xac_suat: 'Thống kê và Xác suất',
    };
    const activeDomains =
      subCfg.mathDomains && subCfg.mathDomains.length > 0
        ? subCfg.mathDomains.map((d) => domainLabels[d] || d).join(', ')
        : 'Theo các bài học đã chọn trong SGK Toán KNTT';

    const mathConfigSection = `
📐 ĐỊNH HƯỚNG BIÊN SOẠN MÔN TOÁN (SGK KẾT NỐI TRI THỨC VỚI CUỘC SỐNG - ${normalizedGrade.toUpperCase()}):
- Mạch kiến thức trọng tâm: ${activeDomains}.
- Ngữ cảnh thực tiễn: ${subCfg.hasContextData !== false ? 'Ưu tiên lồng ghép các bài toán thực tiễn đời sống gần gũi với học sinh THCS (tính tiền, đo đạc, lát gạch, vận tốc, xác suất trò chơi, biểu đồ thống kê).' : 'Kết hợp hài hòa giữa bài tập rèn luyện kĩ năng và bài toán thực tế.'}
- Hình vẽ & Đồ thị minh họa: ${subCfg.prioritizeGeoGebraDiagrams !== false ? 'BẮT BUỘC sinh hình vẽ SVG sắc nét (chuẩn GeoGebra, có nhãn điểm và nét đứt cho cạnh khuất) trong trường "svgDiagram" cho mọi câu hỏi Hình học / Đồ thị hàm số / Biểu đồ.' : 'Sinh hình vẽ SVG cho các câu hỏi hình học cần thiết để học sinh dễ quan sát.'}
`;

    let referenceSection = '';
    if (metadata.referenceContext && metadata.referenceContext.trim()) {
      referenceSection += `
⚠️ GHI CHÚ BỔ SUNG & GIỚI HẠN KIẾN THỨC CỤ THỂ TỪ GIÁO VIÊN (BẮT BUỘC BÁM SÁT):
${metadata.referenceContext.trim()}

🎯 YÊU CẦU PHẠM VI:
1. Chỉ sinh câu hỏi nằm hoàn toàn trong phạm vi các bài học SGK Toán KNTT đã chọn và ghi chú giới hạn của giáo viên.
2. Không đưa kiến thức các bài chưa học hoặc kiến thức lớp trên/bộ sách khác.
`;
    }

    const hasCustomSpec = Boolean(
      metadata.matrixInputMode !== 'auto' &&
      metadata.matrixInputMode !== 'custom' &&
      ((metadata.customSpecContext && metadata.customSpecContext.trim().length >= 20) ||
        (metadata.customSpecImages && metadata.customSpecImages.length > 0))
    );

    const hasCustomMatrix = Boolean(
      metadata.matrixInputMode !== 'auto' &&
      metadata.matrixInputMode !== 'spec' &&
      ((metadata.customMatrixContext && metadata.customMatrixContext.trim().length >= 20) ||
        (metadata.customMatrixImages && metadata.customMatrixImages.length > 0))
    );

    const p1Count = questionCounts.part1_MCQSingle ?? 12;
    const p2Count = questionCounts.part2_MCQTrueFalse ?? 2;
    const p3Count = questionCounts.part3_MCQShort ?? 4;
    const p4Count = questionCounts.part4_Essay ?? 2;
    const totalRequiredQuestions = p1Count + p2Count + p3Count + p4Count;
    const computedExamScores = calculateExamScores(questionCounts);
    const configuredEssayDetails = computedExamScores.essayDetails;

    const buildEssayPerQuestionSpecBlock = () => {
      if (p4Count <= 0) return 'Không có phần Tự luận.';
      const lines = configuredEssayDetails.map((d, idx) => {
        const subCount = Math.max(1, d.subPartsCount || 1);
        const subDesc =
          subCount === 1
            ? 'ĐÚNG 1 ý duy nhất (câu đơn hoàn chỉnh, KHÔNG tách thành ý a, b)'
            : `ĐÚNG ${subCount} ý rõ ràng (${Array.from({ length: subCount }, (_, i) => `${String.fromCharCode(97 + i)})`).join(', ')}), mỗi ý xuống dòng bằng '\\n' trong "content", lời giải trong "essayAnswerGuide" giải từng ý tương ứng và mảng "rubric" có ít nhất ${subCount} tiêu chí ứng với từng ý`;
        const cog = d.cognitiveLevel || 'APPLY';
        return `    + Câu ${idx + 1} Tự luận ("number": ${idx + 1}): Điểm BẮT BUỘC = ${d.points} điểm | Mức độ BẮT BUỘC: "${cog}" (${getCognitiveLabel(cog)}) | Cấu trúc số ý BẮT BUỘC: ${formatSubPartLabels(subCount)} → ${subDesc}.`;
      });
      const distinctPoints = new Set(configuredEssayDetails.map((d) => d.points));
      const unequalWarning =
        distinctPoints.size > 1
          ? `\n    + ⚠️ CẢNH BÁO TỐI QUAN TRỌNG: Giáo viên đã chủ động chia ĐIỂM KHÁC NHAU cho từng câu Tự luận (${configuredEssayDetails
              .map((d, idx) => `Câu ${idx + 1} = ${d.points}đ`)
              .join(', ')}). TUYỆT ĐỐI KHÔNG tự ý chia đều điểm giữa các câu! Phải thiết kế độ dài, số ý và thang điểm "rubric" của MỖI câu khớp CHÍNH XÁC với điểm số riêng đó.`
          : '';
      return `${lines.join('\n')}
    + TỔNG ĐIỂM TẤT CẢ ${p4Count} CÂU TỰ LUẬN CỘNG LẠI PHẢI BẰNG CHÍNH XÁC ${computedExamScores.part4Score} ĐIỂM (khớp tổng toàn đề 10.0 điểm).
    + Với MỖI câu tự luận, trường JSON "points" PHẢI bằng đúng điểm số riêng ở trên và tổng "points" các tiêu chí trong mảng "rubric" PHẢI bằng chính xác điểm số của câu đó!
    + KHÔNG tự ý ghi lặp nhãn điểm như "(1,5 điểm)" hay "(2 điểm)" ở đầu trường "content" vì giao diện đã tự động hiển thị điểm từ trường "points".${unequalWarning}`;
    };

    const mandatoryQuestionsCountSection = `
🚨🚨🚨 QUY ĐỊNH BẮT BUỘC VỀ SỐ LƯỢNG CÂU HỎI TRONG MẢNG "questions" (TUYỆT ĐỐI KHÔNG ĐƯỢC CHỈ SINH 1 CÂU MỖI PHẦN):
Mảng "questions" trong JSON kết quả BẮT BUỘC PHẢI CHỨA ĐỦ TẤT CẢ ${totalRequiredQuestions} CÂU HỎI HOÀN CHỈNH (không được thiếu dù chỉ 1 câu, không được chỉ đưa 1 câu ví dụ):
- PHẦN I (Trắc nghiệm nhiều lựa chọn): BẮT BUỘC SINH ĐỦ CHÍNH XÁC ${p1Count} CÂU HỎI (đánh số "number" từ 1 đến ${p1Count}, mỗi câu 4 phương án A, B, C, D). TUYỆT ĐỐI KHÔNG CHỈ SINH 1 CÂU!
- PHẦN II (Trắc nghiệm Đúng/Sai): BẮT BUỘC SINH ĐỦ CHÍNH XÁC ${p2Count} CÂU HỎI LỚN (đánh số "number" từ 1 đến ${p2Count}, mỗi câu gồm 4 ý a, b, c, d với isCorrect và lời giải). TUYỆT ĐỐI KHÔNG CHỈ SINH 1 CÂU!
- PHẦN III (Trắc nghiệm Trả lời ngắn): BẮT BUỘC SINH ĐỦ CHÍNH XÁC ${p3Count} CÂU HỎI ĐỘC LẬP (đánh số "number" từ 1 đến ${p3Count}). TUYỆT ĐỐI KHÔNG CHỈ SINH 1 CÂU!
- PHẦN IV (Tự luận): BẮT BUỘC SINH ĐỦ CHÍNH XÁC ${p4Count} CÂU HỎI TỰ LUẬN (đánh số "number" từ 1 đến ${p4Count}) kèm hướng dẫn giải chi tiết và mảng "rubric" chấm điểm từng bước.
=> TỔNG CỘNG MẢNG "questions" PHẢI CÓ ĐỦ CHÍNH XÁC ${totalRequiredQuestions} CÂU HỎI!
`;

    let matrixModeSection = '';
    if (hasCustomSpec) {
      matrixModeSection = `
🎯🎯🎯 YÊU CẦU: RA ĐỀ BÁM SÁT BẢNG ĐẶC TẢ CHI TIẾT (CĂN CỨ YÊU CẦU CẦN ĐẠT - YCCĐ & MỨC ĐỘ NHẬN THỨC) 🎯🎯🎯
Giáo viên đã cung cấp BẢNG ĐẶC TẢ ĐỀ KIỂM TRA CHI TIẾT (văn bản hoặc ảnh chụp đính kèm bên dưới).
BẠN BẮT BUỘC TUÂN THỦ NGHIÊM NGẶT:
1. MỖI CÂU HỎI PHẢI ĐỐI ỨNG TRỰC TIẾP VỚI 1 YCCĐ trong Bảng đặc tả và nằm trong phạm vi SGK Toán ${normalizedGrade} KNTT.
2. ĐÚNG CHUẨN TỪNG MỨC ĐỘ NHẬN THỨC (NB, TH, VD, VDC).
3. Mảng "specification" trả về phải giữ trọn vẹn các đơn vị kiến thức (subTopic) và nội dung Yêu cầu cần đạt chi tiết (requirements).

${metadata.customSpecContext ? `
--------------------- NỘI DUNG BẢNG ĐẶC TẢ CHI TIẾT DO GIÁO VIÊN CUNG CẤP ---------------------
${metadata.customSpecContext.trim()}
--------------------- KẾT THÚC BẢNG ĐẶC TẢ CHI TIẾT ---------------------
` : ''}
${metadata.customSpecImages && metadata.customSpecImages.length > 0 ? `
📸 ĐÃ ĐÍNH KÈM ${metadata.customSpecImages.length} ẢNH CHỤP BẢNG ĐẶC TẢ CHI TIẾT:
Hãy phân tích kỹ từng cột trong ảnh chụp để ra đề bám sát 100%!
` : ''}

${mandatoryQuestionsCountSection}
`;
    } else if (hasCustomMatrix) {
      matrixModeSection = `
⚡⚡⚡ YÊU CẦU: RA ĐỀ THEO MA TRẬN MÔN TOÁN ĐÍNH KÈM ⚡⚡⚡
Người dùng đã cung cấp khung Ma trận môn Toán (dạng văn bản hoặc ảnh chụp đính kèm bên dưới).
BẠN BẮT BUỘC TUÂN THỦ NGHIÊM NGẶT:
1. ĐỌC KỸ TỪNG DÒNG, TỪNG CỘT CỦA MA TRẬN VÀ PHÂN BỔ CÂU HỎI CHUẨN SGK TOÁN ${normalizedGrade} KNTT.
2. PHÂN BIỆT RÕ "SỐ CÂU LỚN" VÀ "SỐ Ý":
   - PHẦN I: ${p1Count} câu trắc nghiệm 4 lựa chọn (partType: "PART1").
   - PHẦN II: ${p2Count} CÂU LỚN Đúng/Sai (partType: "PART2"), mỗi câu gồm mảng "trueFalseStatements" 4 ý a, b, c, d.
   - PHẦN III: ${p3Count} câu trả lời ngắn (partType: "PART3").
   - PHẦN IV: ${p4Count} câu tự luận (partType: "PART4") kèm lời giải chi tiết và rubric.
3. TỔNG ĐIỂM TOÀN BỘ ĐỀ THI PHẢI BẰNG ĐÚNG 10.0 ĐIỂM.

${metadata.customMatrixContext ? `
--------------------- NỘI DUNG MA TRẬN TOÁN CUNG CẤP ---------------------
${metadata.customMatrixContext.trim()}
--------------------- KẾT THÚC MA TRẬN TOÁN ---------------------
` : ''}
${metadata.customMatrixImages && metadata.customMatrixImages.length > 0 ? `
📸 ĐÃ ĐÍNH KÈM ${metadata.customMatrixImages.length} ẢNH CHỤP KHUNG MA TRẬN:
Hãy phân tích kỹ từng hàng, từng cột và 3 mức độ đánh giá trong ảnh chụp ma trận để sinh đề bám sát 100%!
` : ''}

${mandatoryQuestionsCountSection}
`;
    } else {
      const examScores = computedExamScores;
      const essayDetails = configuredEssayDetails;
      const advPct = Number(cognitiveRatio?.advanced || 0);
      const remPct = Number(cognitiveRatio?.remember || 0);
      const undPct = Number(cognitiveRatio?.understand || 0);
      const appPct = Number(cognitiveRatio?.apply || 0);
      const examTotalPts = totalPoints || 10.0;
      const targetAdvPts = Math.round(examTotalPts * (advPct / 100) * 100) / 100;
      const targetAppPts = Math.round(examTotalPts * (appPct / 100) * 100) / 100;
      const targetUndPts = Math.round(examTotalPts * (undPct / 100) * 100) / 100;
      const targetRemPts = Math.round(examTotalPts * (remPct / 100) * 100) / 100;

      const configuredAdvInP4 =
        p4Count > 0
          ? essayDetails.length > 0
            ? essayDetails.filter((d) => d.cognitiveLevel === 'ADVANCED').length
            : questionCounts.part4_AdvancedCount !== undefined
            ? questionCounts.part4_AdvancedCount
            : advPct > 0
            ? Math.max(1, Math.floor(p4Count / 2))
            : 0
          : 0;

      const minRequiredAdvQuestions =
        advPct > 0 || configuredAdvInP4 > 0
          ? Math.max(
              1,
              configuredAdvInP4 > 0
                ? configuredAdvInP4
                : Math.round(totalRequiredQuestions * (advPct / 100))
            )
          : 0;

      const vdcMandatoryDirective =
        advPct > 0 || configuredAdvInP4 > 0
          ? `
🚨 QUY ĐỊNH BẮT BUỘC VỀ CÂU HỎI VẬN DỤNG CAO ("cognitiveLevel": "ADVANCED" / [VDC]):
- Giáo viên đã chọn tỷ lệ Vận dụng cao = ${advPct}% (~${targetAdvPts} điểm / ${examTotalPts} điểm)${configuredAdvInP4 > 0 ? ` và có ${configuredAdvInP4} câu Tự luận mức VDC` : ''}.
- BẮT BUỘC phải sinh ÍT NHẤT ${minRequiredAdvQuestions} câu hỏi trong mảng "questions" có đúng trường "cognitiveLevel": "ADVANCED" (TUYỆT ĐỐI KHÔNG ĐƯỢC để 0 câu "ADVANCED" hoặc gộp hết thành "APPLY"!).
${
  p4Count > 0 && configuredAdvInP4 > 0
    ? `- Cụ thể: đặt đúng các câu Tự luận đã gán mức VDC ở bảng cấu hình PHẦN IV bên dưới mang "cognitiveLevel": "ADVANCED"${
        targetAdvPts > examScores.totalAdvScore + 0.25 && (p1Count + p2Count + p3Count) > 0
          ? ' và bổ sung thêm câu "ADVANCED" ở PHẦN III (Trả lời ngắn) hoặc câu cuối PHẦN I để tổng điểm mức VDC đạt khoảng ' + targetAdvPts + ' điểm'
          : ''
      }.`
    : p4Count > 0
    ? `- Đặt các câu "ADVANCED" ở PHẦN III (Trả lời ngắn), câu cuối PHẦN I hoặc câu cuối PHẦN IV sao cho tổng điểm mức VDC đạt khoảng ${targetAdvPts} điểm.`
    : `- Vì đề thi không có Phần IV Tự luận, BẮT BUỘC đặt ít nhất ${minRequiredAdvQuestions} câu mang "cognitiveLevel": "ADVANCED" tại PHẦN III (Trả lời ngắn), PHẦN II hoặc các câu cuối PHẦN I để tổng điểm mức VDC đạt khoảng ${targetAdvPts} điểm.`
}
- Các câu "ADVANCED" phải thực sự có tính phân hóa học sinh giỏi trong phạm vi SGK Toán ${normalizedGrade} KNTT (ví dụ: tìm GTLN/GTNN, chứng minh bất đẳng thức/chia hết nâng cao, giải bài toán thực tiễn tổng hợp nhiều bước, bài toán hình học có đường phụ hoặc cực trị hình học phù hợp ${normalizedGrade}).`
          : `
- Tỷ lệ Vận dụng cao = 0%: Không cần sinh câu "ADVANCED", phân bổ hoàn toàn vào 3 mức REMEMBER, UNDERSTAND, APPLY.`;

      const essayPerQuestionSpecBlock = buildEssayPerQuestionSpecBlock();

      matrixModeSection = `
📊 CẤU TRÚC SỐ LƯỢNG CÂU HỎI THEO DẠNG VÀ THANG ĐIỂM CHI TIẾT:
- Phần I (Trắc nghiệm 4 lựa chọn): ${questionCounts.part1_MCQSingle} câu (Mỗi câu ${questionCounts.part1_PointsPerQuestion ?? 0.25} điểm, Tổng = ${examScores.part1Score}đ)
- Phần II (Trắc nghiệm Đúng/Sai): ${questionCounts.part2_MCQTrueFalse} câu (Mỗi câu ${questionCounts.part2_PointsPerQuestion ?? 1.0} điểm, gồm chính xác ${questionCounts.part2_TFStatementsPerQuestion ?? 4} ý Đúng/Sai, điểm chia đều: ${((questionCounts.part2_PointsPerQuestion ?? 1.0) / (questionCounts.part2_TFStatementsPerQuestion ?? 4)).toFixed(2)}đ/ý, Tổng = ${examScores.part2Score}đ)
- Phần III (Trắc nghiệm Trả lời ngắn): ${questionCounts.part3_MCQShort} câu (Mỗi câu ${questionCounts.part3_PointsPerQuestion ?? 0.25} điểm, Tổng = ${examScores.part3Score}đ)
- Phần IV (Tự luận): ${questionCounts.part4_Essay} câu tự luận (Tổng = ${examScores.part4Score}đ).
  * BẮT BUỘC ĐẢM BẢO TỔNG ĐIỂM TOÀN ĐỀ THI LÀ ĐÚNG 10.0 ĐIỂM.
  * CẤU HÌNH CHI TIẾT BẮT BUỘC CHO TỪNG CÂU TỰ LUẬN (TUYỆT ĐỐI TUÂN THỦ ĐIỂM SỐ RIÊNG, SỐ Ý VÀ MỨC ĐỘ CỦA TỪNG CÂU):
${essayPerQuestionSpecBlock}

🎯 TỶ LỆ MỨC ĐỘ NHẬN THỨC (BẮT BUỘC BÁM SÁT ĐỦ CẢ 4 MỨC):
- Nhận biết ("cognitiveLevel": "REMEMBER"): ${remPct}% (~${targetRemPts} điểm)
- Thông hiểu ("cognitiveLevel": "UNDERSTAND"): ${undPct}% (~${targetUndPts} điểm)
- Vận dụng ("cognitiveLevel": "APPLY"): ${appPct}% (~${targetAppPts} điểm)
- Vận dụng cao ("cognitiveLevel": "ADVANCED"): ${advPct}% (~${targetAdvPts} điểm)
${vdcMandatoryDirective}

${mandatoryQuestionsCountSection}
`;
    }

    return `
HÃY SINH MA TRẬN, BẢNG ĐẶC TẢ VÀ ĐỀ KIỂM TRA MÔN TOÁN CHUẨN CÔNG VĂN 7991/BGDĐT CHO THÔNG TIN SAU:

📌 THÔNG TIN CHUNG:
- Trường: ${schoolName || 'Trường THCS'}
- Môn học: Toán
- Khối lớp: ${normalizedGrade} (THCS)
- Học kỳ: ${semester} | Năm học: ${schoolYear}
- Tên kỳ thi / Bài kiểm tra: ${examTitle}
- Tên bài / Chương / Chủ đề: ${chapterTitle}
- Bộ sách giáo khoa duy nhất: ${KNTT_CURRICULUM_NAME} (NXB Giáo dục Việt Nam - Đính kèm)
- Thời gian làm bài: ${durationMinutes} phút
- Thang điểm tổng: ${totalPoints} điểm
- Chế độ đề: ${hasCustomSpec ? '100% Bám sát Bảng đặc tả chi tiết (Chuẩn Yêu cầu cần đạt YCCĐ)' : hasCustomMatrix ? '100% Theo Ma trận bộ môn' : modeDescription}
${(() => {
  const mFmt = metadata.matrixOutputFormat || 'cv7991';
  if (mFmt === 'cv7991') {
    return `
📋 ĐỊNH DẠNG MA TRẬN & BẢN ĐẶC TẢ YÊU CẦU: CHUẨN CÔNG VĂN 7991/BGDĐT (16 CỘT - ĐỊNH DẠNG CHÍNH):
- BẮT BUỘC chỉ sinh 1 khung ma trận và 1 bản đặc tả DUY NHẤT theo chuẩn 16 cột Công văn 7991/BGDĐT.
- LƯU Ý QUAN TRỌNG VỀ MỨC VẬN DỤNG CAO (VDC): Khung ma trận CV 7991 gộp chung cột Vận dụng ("apply") cho cả câu Vận dụng (APPLY) và Vận dụng cao (ADVANCED), NHƯNG trong mảng "questions" BẮT BUỘC phải giữ nguyên "cognitiveLevel": "ADVANCED" cho các câu Vận dụng cao (TUYỆT ĐỐI KHÔNG đổi "ADVANCED" thành "APPLY").`;
  } else if (mFmt === 'classic') {
    return `
📋 ĐỊNH DẠNG MA TRẬN & BẢN ĐẶC TẢ YÊU CẦU: ĐỊNH DẠNG TRUYỀN THỐNG (5 CỘT YCCĐ):
- Sinh bảng đặc tả và ma trận theo từng chủ đề, đơn vị kiến thức gắn liền với Yêu cầu cần đạt chi tiết.`;
  }
  return `
📋 ĐỊNH DẠNG MA TRẬN & BẢN ĐẶC TẢ: XUẤT CẢ 2 ĐỊNH DẠNG (Chuẩn CV 7991 và Bảng đặc tả chi tiết YCCĐ).`;
})()}

${knttCurriculumSection}
${mathConfigSection}
${referenceSection}
${matrixModeSection}

${blueprintText}
${existingQuestionsToAvoid && existingQuestionsToAvoid.length > 0 ? `
🚫 DANH SÁCH CÂU HỎI ĐÃ XUẤT HIỆN TRONG CÁC ĐỀ TRƯỚC / MÃ ĐỀ KHÁC (${Math.min(existingQuestionsToAvoid.length, 60)} câu — CẤM LẶP LẠI CẢ NỘI DUNG, KHUÔN MẪU LẪN TÌNH HUỐNG):
- KHÔNG ĐƯỢC sinh câu hỏi có cùng tình huống, cùng biểu thức, hoặc cùng cấu trúc bài toán rồi chỉ thay đổi vài con số so với bất kỳ mục nào dưới đây:
${existingQuestionsToAvoid.slice(0, 60).map((q, idx) => `  [${idx + 1}] ${q}`).join('\n')}
` : ''}

🛑 CẢNH BÁO TỐI QUAN TRỌNG VỀ NỘI DUNG CÂU HỎI & PHƯƠNG ÁN LỰA CHỌN:
1. TRƯỜNG "content" CỦA MỖI CÂU HỎI:
   - BẮT BUỘC là ĐẦY ĐỦ TOÀN BỘ VĂN BẢN ĐỀ BÀI CÂU HỎI (Ví dụ: "Cho tam giác $ABC$ vuông tại $A$ có $AB = 6\\text{ cm}$...").
   - TUYỆT ĐỐI KHÔNG ĐƯỢC điền số thứ tự như "0", "1", "2" vào trường "content" hay để rỗng!
2. TRƯỜNG "options" CỦA PHẦN I (4 PHƯƠNG ÁN LỰA CHỌN):
   - BẮT BUỘC là mảng gồm đúng 4 đối tượng A, B, C, D với nội dung đáp số/công thức thật (KHÔNG để placeholder "Phương án A"...).
3. Phần I có "correctOption" ('A'|'B'|'C'|'D') và "explanation".
4. Phần II (Đúng/Sai) có đúng 4 ý a, b, c, d với "content", "isCorrect": true/false và "explanation".
5. Phần III (Trả lời ngắn) có "shortAnswer" là đáp số cụ thể (ví dụ: "15", "-2,5", "24 cm").
6. Phần IV (Tự luận) có "essayAnswerGuide" giải chi tiết từng bước và mảng "rubric" chia điểm cụ thể có tổng đúng bằng trường "points".

🛑 QUY ĐỊNH BẮT BUỘC VỀ MA TRẬN & BẢN ĐẶC TẢ (CV 7991/BGDĐT):
1. Mảng "matrix" và mảng "specification" PHẢI phân chia thành 2 đến 5 ĐƠN VỊ KIẾN THỨC cụ thể (subTopic) tương ứng trực tiếp với các bài học trong SGK Toán ${normalizedGrade} KNTT đã chọn.
2. Trong mảng "specification", trường "requirements" của TỪNG đơn vị kiến thức BẮT BUỘC viết đủ các gạch đầu dòng theo 3 mức độ:
   "- Biết: [YCCĐ mức Nhận biết từ SGK KNTT]\\n- Hiểu: [YCCĐ mức Thông hiểu từ SGK KNTT]\\n- Vận dụng: [YCCĐ mức Vận dụng / VDC từ SGK KNTT]"
3. Điểm "totalPoints" và "percentage" của từng dòng phải khớp chính xác với điểm các câu hỏi, tổng bằng ${totalPoints || 10.0}đ và 100%.

YÊU CẦU ĐẦU RA JSON CHÍNH XÁC THEO SCHEMA SAU:
{
  "matrix": [
    {
      "stt": 1,
      "topic": "${chapterTitle || 'Chương I'}",
      "subTopic": "Đơn vị kiến thức 1 (theo bài học SGK KNTT)",
      "part1": { "remember": "1, 2", "understand": "3", "apply": "" },
      "part2": { "remember": "1a, 1b", "understand": "1c", "apply": "1d" },
      "part3": { "remember": "1", "understand": "2", "apply": "" },
      "part4": { "remember": "", "understand": "", "apply": "1" },
      "totalRemember": 4,
      "totalUnderstand": 3,
      "totalApply": 2,
      "totalQuestions": 5,
      "totalPoints": 5.0,
      "percentage": 50.0
    },
    {
      "stt": 2,
      "topic": "${chapterTitle || 'Chương I'}",
      "subTopic": "Đơn vị kiến thức 2 (theo bài học SGK KNTT)",
      "part1": { "remember": "4, 5", "understand": "6", "apply": "7" },
      "part2": { "remember": "2a", "understand": "2b, 2c", "apply": "2d" },
      "part3": { "remember": "", "understand": "3", "apply": "4" },
      "part4": { "remember": "", "understand": "", "apply": "2" },
      "totalRemember": 3,
      "totalUnderstand": 4,
      "totalApply": 3,
      "totalQuestions": 5,
      "totalPoints": 5.0,
      "percentage": 50.0
    }
  ],
  "specification": [
    {
      "stt": 1,
      "topic": "${chapterTitle || 'Chương I'}",
      "subTopic": "Đơn vị kiến thức 1 (theo bài học SGK KNTT)",
      "requirements": "- Biết: Nhận biết và phát biểu được khái niệm, tính chất cơ bản.\\n- Hiểu: Thực hiện được phép tính, biến đổi và giải thích được cách làm.\\n- Vận dụng: Vận dụng giải quyết các bài toán thực tiễn.",
      "part1": { "remember": "1, 2", "understand": "3", "apply": "" },
      "part2": { "remember": "1a, 1b", "understand": "1c", "apply": "1d" },
      "part3": { "remember": "1", "understand": "2", "apply": "" },
      "part4": { "remember": "", "understand": "", "apply": "1" },
      "totalPoints": 5.0
    },
    {
      "stt": 2,
      "topic": "${chapterTitle || 'Chương I'}",
      "subTopic": "Đơn vị kiến thức 2 (theo bài học SGK KNTT)",
      "requirements": "- Biết: Nhớ và chỉ ra được các công thức, quy tắc.\\n- Hiểu: Giải thích được các bước biến đổi và quan hệ giữa các đại lượng.\\n- Vận dụng: Vận dụng giải bài toán tổng hợp, bài toán thực tế.",
      "part1": { "remember": "4, 5", "understand": "6", "apply": "7" },
      "part2": { "remember": "2a", "understand": "2b, 2c", "apply": "2d" },
      "part3": { "remember": "", "understand": "3", "apply": "4" },
      "part4": { "remember": "", "understand": "", "apply": "2" },
      "totalPoints": 5.0
    }
  ],
  "questions": [
    // ⚠️ CHÚ Ý: DƯỚI ĐÂY CHỈ LÀ KHUNG CẤU TRÚC JSON (SCHEMA) CHO 4 PHẦN — TUYỆT ĐỐI KHÔNG SAO CHÉP NỘI DUNG GIỮ CHỖ!
    // BẠN BẮT BUỘC PHẢI TỰ SÁNG TÁC ĐỦ ${p1Count} CÂU PHẦN I, ${p2Count} CÂU LỚN PHẦN II, ${p3Count} CÂU PHẦN III, ${p4Count} CÂU PHẦN IV HOÀN TOÀN MỚI THEO ĐÚNG BÀI HỌC ĐÃ CHỌN!
    {
      "id": "q-1",
      "partType": "PART1",
      "partTitle": "PHẦN I. Câu hỏi trắc nghiệm nhiều phương án lựa chọn",
      "number": 1,
      "content": "<Đề bài câu hỏi Phần I hoàn toàn mới theo bài học SGK KNTT đã chọn, công thức bọc trong $...$>",
      "cognitiveLevel": "REMEMBER",
      "points": ${questionCounts.part1_PointsPerQuestion ?? 0.25},
      "topic": "<Tên đơn vị kiến thức khớp với subTopic trong ma trận>",
      "competency": "Năng lực giao tiếp toán học",
      "competencyCode": "NL GTTH",
      "options": [
        { "key": "A", "content": "<Phương án A cụ thể>" },
        { "key": "B", "content": "<Phương án B cụ thể>" },
        { "key": "C", "content": "<Phương án C cụ thể>" },
        { "key": "D", "content": "<Phương án D cụ thể>" }
      ],
      "correctOption": "A",
      "explanation": "<Lời giải chi tiết bằng tiếng Việt sư phạm, không dùng tiếng Anh>"
    },
    {
      "id": "q-p2-1",
      "partType": "PART2",
      "partTitle": "PHẦN II. Câu hỏi trắc nghiệm Đúng/Sai",
      "number": 1,
      "content": "<Đề dẫn ngữ cảnh / dữ kiện bài toán Phần II hoàn toàn mới theo bài học đã chọn>",
      "cognitiveLevel": "UNDERSTAND",
      "points": ${questionCounts.part2_PointsPerQuestion ?? 1.0},
      "topic": "<Tên đơn vị kiến thức khớp với subTopic trong ma trận>",
      "competency": "Năng lực tư duy và lập luận toán học",
      "competencyCode": "NL TDLL",
      "trueFalseStatements": [
        { "key": "a", "content": "<Mệnh đề a cụ thể>", "isCorrect": true },
        { "key": "b", "content": "<Mệnh đề b cụ thể>", "isCorrect": false },
        { "key": "c", "content": "<Mệnh đề c cụ thể>", "isCorrect": true },
        { "key": "d", "content": "<Mệnh đề d cụ thể>", "isCorrect": false }
      ],
      "explanation": "<Giải thích rõ từng ý a, b, c, d bằng tiếng Việt>"
    },
    {
      "id": "q-p3-1",
      "partType": "PART3",
      "partTitle": "PHẦN III. Câu hỏi trắc nghiệm trả lời ngắn",
      "number": 1,
      "content": "<Đề bài câu hỏi trả lời ngắn hoàn toàn mới theo bài học đã chọn>",
      "cognitiveLevel": "${Number(cognitiveRatio?.advanced || 0) > 0 && p4Count === 0 ? 'ADVANCED' : 'APPLY'}",
      "points": ${questionCounts.part3_PointsPerQuestion ?? 0.25},
      "topic": "<Tên đơn vị kiến thức khớp với subTopic trong ma trận>",
      "competency": "Năng lực giải quyết vấn đề toán học",
      "competencyCode": "NL GQVĐ",
      "shortAnswer": "<Đáp số ngắn gọn chính xác>",
      "explanation": "<Trình bày các bước tính ra đáp số bằng tiếng Việt>"
    },
    {
      "id": "q-p4-1",
      "partType": "PART4",
      "partTitle": "PHẦN IV. Tự luận",
      "number": 1,
      "content": "<Đề bài câu hỏi Tự luận hoàn toàn mới, tuân thủ chính xác số ý và mức độ đã cấu hình ở Phần IV>",
      "cognitiveLevel": "${configuredEssayDetails[0]?.cognitiveLevel || (Number(cognitiveRatio?.advanced || 0) > 0 ? 'ADVANCED' : 'APPLY')}",
      "points": ${configuredEssayDetails[0]?.points ?? 1.0},
      "topic": "<Tên đơn vị kiến thức khớp với subTopic trong ma trận>",
      "competency": "Năng lực mô hình hoá toán học",
      "competencyCode": "NL MHH",
      "essayAnswerGuide": "<Hướng dẫn giải chi tiết từng bước / từng ý bằng tiếng Việt>",
      "rubric": [
        { "criteria": "<Tiêu chí chấm bước 1>", "points": ${Math.round(((configuredEssayDetails[0]?.points ?? 1.0) / 2) * 100) / 100}, "description": "<Mô tả chi tiết yêu cầu đạt điểm bước 1>" },
        { "criteria": "<Tiêu chí chấm bước 2>", "points": ${Math.round(((configuredEssayDetails[0]?.points ?? 1.0) - Math.round(((configuredEssayDetails[0]?.points ?? 1.0) / 2) * 100) / 100) * 100) / 100}, "description": "<Mô tả chi tiết yêu cầu đạt điểm bước 2>" }
      ],
      "explanation": "<Ghi chú chấm điểm / lưu ý trình bày nếu có>"
    }
  ]
}

🛑 QUY TẮC BẮT BUỘC VỀ SỐ LƯỢNG, MỨC ĐỘ NHẬN THỨC VÀ ĐÁP ÁN TRONG MẢNG "questions":
1. Mảng "questions" PHẢI CHỨA ĐỦ 100% TẤT CẢ ${totalRequiredQuestions} CÂU HỎI (${p1Count} câu Phần I + ${p2Count} câu lớn Phần II + ${p3Count} câu Phần III + ${p4Count} câu Phần IV). TUYỆT ĐỐI KHÔNG CHỈ SINH 1 CÂU MỖI PHẦN!
2. Trường "cognitiveLevel" CHỈ dùng 4 giá trị chuẩn: "REMEMBER" (Nhận biết), "UNDERSTAND" (Thông hiểu), "APPLY" (Vận dụng), "ADVANCED" (Vận dụng cao).${Number(cognitiveRatio?.advanced || 0) > 0 ? ` Vì tỷ lệ Vận dụng cao là ${cognitiveRatio.advanced}%, BẮT BUỘC phải có câu hỏi mang "cognitiveLevel": "ADVANCED" đúng yêu cầu (KHÔNG được trả về 0 câu "ADVANCED").` : ''}
3. TẤT CẢ các câu hỏi trong mảng "questions" đều BẮT BUỘC có đáp án, biểu điểm và lời giải chi tiết.
4. Đánh số lại thứ tự câu (number) bắt đầu từ 1 cho từng phần.

📐 QUY TẮC TRÌNH BÀY CÔNG THỨC TOÁN SGK KNTT & LATEX:
1. BẮT BUỘC bọc TẤT CẢ công thức toán học, tập hợp, biến số, phép tính trong cặp dấu $...$.
2. Dùng '\\cdot' cho dấu nhân ($4^2 \\cdot 5$), dùng dấu phẩy ',' cho số thập phân ($2,5$), dùng dấu chấm phẩy ';' phân tách phần tử tập hợp ($\\{9; 10; 11\\}$), dùng '\\vdots' cho chia hết ($x \\vdots 12$), dùng '\\mid' cho tập hợp, dùng '\\le', '\\ge', '\\ne', '\\tan'.
3. LỜI GIẢI CHI TIẾT ('explanation', 'essayAnswerGuide'): 100% bằng TIẾNG VIỆT sư phạm, KHÔNG xuất tiếng Anh hoặc lập luận nội bộ.
`;
  }

  /**
   * Tạo prompt yêu cầu AI tạo lại riêng 1 câu hỏi Toán SGK KNTT cụ thể theo yêu cầu của giáo viên
   */
  static buildRegenerateQuestionPrompt(
    originalQuestion: Question,
    metadata: ExamMetadata,
    teacherPrompt?: string,
    existingQuestions: Question[] = [],
    extraAvoidTexts: string[] = []
  ): string {
    const normalizedGrade = normalizeKnttGrade(metadata.grade);
    const knttCurriculumSection = buildKnttCurriculumPromptContext(
      normalizedGrade,
      metadata.semester,
      metadata.chapterTitle,
      metadata.subjectConfig?.selectedKnttLessonIds
    );

    const avoidQuestions = [
      ...existingQuestions
        .filter((q) => q.id !== originalQuestion.id)
        .map((q) => (q.content ? q.content.trim().slice(0, 140) : ''))
        .filter(Boolean),
      ...extraAvoidTexts.map((t) => t.trim().slice(0, 140)).filter(Boolean),
    ].slice(0, 18);

    const { blueprintText } = this.buildVariationBlueprint('Tái tạo 1 câu hỏi khác biệt hoàn toàn');

    let partDesc = '';
    if (originalQuestion.partType === 'PART1') {
      partDesc = `Phần I: Trắc nghiệm 4 lựa chọn (A, B, C, D). Bắt buộc cung cấp trường "options" gồm đúng 4 phần tử với key: 'A', 'B', 'C', 'D' và trường "correctOption" ('A'|'B'|'C'|'D').`;
    } else if (originalQuestion.partType === 'PART2') {
      partDesc = `Phần II: Trắc nghiệm Đúng/Sai. Bắt buộc cung cấp 1 lệnh hỏi chính trong "content" và trường "trueFalseStatements" gồm đúng 4 ý 'a', 'b', 'c', 'd' kèm "isCorrect" (true/false) cho từng ý.`;
    } else if (originalQuestion.partType === 'PART3') {
      partDesc = `Phần III: Trắc nghiệm Trả lời ngắn. Bắt buộc cung cấp trường "shortAnswer" chứa kết quả ngắn gọn.`;
    } else {
      partDesc = `Phần IV: Tự luận. Bắt buộc cung cấp trường "essayAnswerGuide" (lời giải chi tiết) và mảng "rubric" (thang điểm chi tiết từng bước, tổng điểm BẮT BUỘC bằng chính xác ${originalQuestion.points || 1.0}).`;
    }

    const entropySeed = Math.random().toString(36).substring(2, 8).toUpperCase() + '_' + Date.now();
    const halfPts = Math.round((originalQuestion.points || 1.0) * 0.5 * 100) / 100;
    const secondHalfPts = Math.round(((originalQuestion.points || 1.0) - halfPts) * 100) / 100;

    let partSpecificFields = '';
    if (originalQuestion.partType === 'PART1') {
      partSpecificFields = `"options": [
    { "key": "A", "content": "..." },
    { "key": "B", "content": "..." },
    { "key": "C", "content": "..." },
    { "key": "D", "content": "..." }
  ],
  "correctOption": "A",`;
    } else if (originalQuestion.partType === 'PART2') {
      partSpecificFields = `"trueFalseStatements": [
    { "key": "a", "content": "...", "isCorrect": true },
    { "key": "b", "content": "...", "isCorrect": false },
    { "key": "c", "content": "...", "isCorrect": true },
    { "key": "d", "content": "...", "isCorrect": false }
  ],`;
    } else if (originalQuestion.partType === 'PART3') {
      partSpecificFields = `"shortAnswer": "...",`;
    } else if (originalQuestion.partType === 'PART4') {
      partSpecificFields = `"essayAnswerGuide": "...",
  "rubric": [
    { "criteria": "...", "points": ${halfPts}, "description": "..." },
    { "criteria": "...", "points": ${secondHalfPts}, "description": "..." }
  ],`;
    }

    const specContextPart = metadata.customSpecContext
      ? `- Bảng đặc tả / YCCĐ của tổ bộ môn:\n${metadata.customSpecContext.slice(0, 800)}\n`
      : '';

    const avoidSection = avoidQuestions.length > 0
      ? `4. CÁC CÂU HỎI KHÁC TRONG ĐỀ VÀ CÁC ĐỀ CŨ (CẤM TRÙNG Ý TƯỞNG, KHUÔN MẪU HOẶC NGỮ CẢNH):\n- ${avoidQuestions.join('\n- ')}\n`
      : '';

    const teacherSection = teacherPrompt && teacherPrompt.trim()
      ? `5. YÊU CẦU ĐẶC BIỆT / GỢI Ý CỦA GIÁO VIÊN:\n👉 "${teacherPrompt.trim()}"\n(Hãy ưu tiên đáp ứng chính xác nguyện vọng/yêu cầu này của giáo viên!)`
      : '5. Hãy sáng tác một câu hỏi Toán HOÀN TOÀN MỚI (khác hẳn dạng bài, ngữ cảnh, tên điểm/biến số và số liệu so với câu cũ), chất lượng cao, bám sát SGK Kết nối tri thức.';

    return `YÊU CẦU: BẠN LÀ CHUYÊN GIA MÔN TOÁN THCS THEO SGK KẾT NỐI TRI THỨC VỚI CUỘC SỐNG (GDPT 2018). HÃY TẠO LẠI RIÊNG 1 CÂU HỎI THAY THẾ HOÀN TOÀN KHÁC BIỆT CHO CÂU HỎI HIỆN TẠI (Entropy: ${entropySeed}).

1. THÔNG TIN BỘ MÔN & SÁCH GIÁO KHOA NGUỒN:
- Môn học: Toán (${normalizedGrade})
- Bộ sách duy nhất: ${KNTT_CURRICULUM_NAME} (NXB Giáo dục Việt Nam)
- Chủ đề / Mạch kiến thức: ${metadata.chapterTitle}
${specContextPart}
${knttCurriculumSection}

2. YÊU CẦU ĐẶC TẢ KỸ THUẬT CỦA CÂU HỎI CẦN TẠO:
- Hình thức câu hỏi: ${partDesc}
- Mức độ nhận thức (BẮT BUỘC): ${originalQuestion.cognitiveLevel} (${originalQuestion.cognitiveLevel === 'REMEMBER' ? 'Nhận biết' : originalQuestion.cognitiveLevel === 'UNDERSTAND' ? 'Thông hiểu' : originalQuestion.cognitiveLevel === 'APPLY' ? 'Vận dụng' : 'Vận dụng cao'})
- Điểm số (BẮT BUỘC GIỮ CHÍNH XÁC): ${originalQuestion.points || 0.25} điểm
- Đơn vị kiến thức / Mạch bài: ${originalQuestion.topic || metadata.chapterTitle}

3. NỘI DUNG CÂU HỎI CŨ CẦN THAY THẾ (TUYỆT ĐỐI KHÔNG LẶP LẠI Ý TƯỞNG, NGỮ CẢNH HOẶC KHUÔN MẪU NÀY):
"${originalQuestion.content}"

${avoidSection}
${teacherSection}

${blueprintText}

6. QUY TẮC CÔNG THỨC TOÁN KNTT & LATEX:
- Bọc toàn bộ ký hiệu và công thức toán trong $...$. Không bọc chữ tiếng Việt trong $.
- Dùng dấu phẩy cho số thập phân, '\\cdot' cho dấu nhân, ';' phân cách phần tử tập hợp.
- Nếu là câu hình học hoặc đồ thị, cung cấp thẻ <svg viewBox='0 0 400 300' ...> rõ đẹp trong "svgDiagram" (dùng dấu nháy đơn cho thuộc tính).
- Trả về đúng 1 JSON Object duy nhất đại diện cho câu hỏi (không bọc trong mảng, không có text dẫn ngoài JSON).

Định dạng JSON Object trả về:
{
  "content": "Nội dung câu hỏi Toán mới hoàn chỉnh...",
  "partType": "${originalQuestion.partType}",
  "cognitiveLevel": "${originalQuestion.cognitiveLevel}",
  "points": ${originalQuestion.points || 0.25},
  "topic": "${originalQuestion.topic || metadata.chapterTitle}",
  "competency": "Năng lực đặc thù Toán học tương ứng...",
  "competencyCode": "NL TDLL | NL MHH | NL GQVĐ | NL GTTH | NL CCTH",
  ${partSpecificFields}
  "explanation": "Lời giải hoặc giải thích chi tiết bằng tiếng Việt...",
  "svgDiagram": ""
}`;
  }
}
