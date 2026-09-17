const { getPool, sql } = require('../config/database');

const TEST_QUESTIONS_10 = [
  {
    QuestionId: 1,
    QuestionText: 'Câu 1: 1 + 1 bằng bao nhiêu?',
    OptionA: '1',
    OptionB: '2',
    OptionC: '3',
    OptionD: '4',
    CorrectAnswer: 'B',
    Category: 'Toán Test'
  },
  {
    QuestionId: 2,
    QuestionText: 'Câu 2: Phép tính 1 + 1 có kết quả là:',
    OptionA: '2',
    OptionB: '0',
    OptionC: '5',
    OptionD: '10',
    CorrectAnswer: 'A',
    Category: 'Toán Test'
  },
  {
    QuestionId: 3,
    QuestionText: 'Câu 3: Một cộng một bằng:',
    OptionA: '3',
    OptionB: '4',
    OptionC: '2',
    OptionD: '1',
    CorrectAnswer: 'C',
    Category: 'Toán Test'
  },
  {
    QuestionId: 4,
    QuestionText: 'Câu 4: 1 + 1 = ?',
    OptionA: '6',
    OptionB: '7',
    OptionC: '8',
    OptionD: '2',
    CorrectAnswer: 'D',
    Category: 'Toán Test'
  },
  {
    QuestionId: 5,
    QuestionText: 'Câu 5: Tính: 1 + 1 = ?',
    OptionA: '1',
    OptionB: '2',
    OptionC: '3',
    OptionD: '5',
    CorrectAnswer: 'B',
    Category: 'Toán Test'
  },
  {
    QuestionId: 6,
    QuestionText: 'Câu 6: 1 + 1 = ?',
    OptionA: '2',
    OptionB: '1',
    OptionC: '0',
    OptionD: '4',
    CorrectAnswer: 'A',
    Category: 'Toán Test'
  },
  {
    QuestionId: 7,
    QuestionText: 'Câu 7: Kết quả của 1 + 1 là:',
    OptionA: '11',
    OptionB: '1',
    OptionC: '2',
    OptionD: '3',
    CorrectAnswer: 'C',
    Category: 'Toán Test'
  },
  {
    QuestionId: 8,
    QuestionText: 'Câu 8: 1 + 1 = ?',
    OptionA: '5',
    OptionB: '4',
    OptionC: '3',
    OptionD: '2',
    CorrectAnswer: 'D',
    Category: 'Toán Test'
  },
  {
    QuestionId: 9,
    QuestionText: 'Câu 9: Điền số thích hợp: 1 + 1 = [ ? ]',
    OptionA: '2',
    OptionB: '0',
    OptionC: '8',
    OptionD: '9',
    CorrectAnswer: 'A',
    Category: 'Toán Test'
  },
  {
    QuestionId: 10,
    QuestionText: 'Câu 10: 1 + 1 = ?',
    OptionA: '0',
    OptionB: '2',
    OptionC: '4',
    OptionD: '6',
    CorrectAnswer: 'B',
    Category: 'Toán Test'
  }
];

const ORIGINAL_PHILOSOPHY_QUESTIONS = [
  {
    QuestionId: 1,
    QuestionText: 'Theo quan điểm của triết học Mác – Lênin, thực tiễn là gì?',
    OptionA: 'Là sự phản ánh hiện thực vào ý thức',
    OptionB: 'Là toàn bộ hoạt động vật chất có mục đích, mang tính lịch sử - xã hội của con người',
    OptionC: 'Là quá trình vận động của thế giới vật chất',
    OptionD: 'Là sự thống nhất thuần túy giữa lý luận và ý niệm',
    CorrectAnswer: 'B',
    Category: 'Nhận thức luận'
  },
  {
    QuestionId: 2,
    QuestionText: 'Định nghĩa vật chất kinh điển của V.I. Lênin được nêu trong tác phẩm nào?',
    OptionA: 'Biện chứng của tự nhiên',
    OptionB: 'Chủ nghĩa duy vật và chủ nghĩa kinh nghiệm phê phán',
    OptionC: 'Tuyên ngôn của Đảng Cộng sản',
    OptionD: 'Bút ký triết học',
    CorrectAnswer: 'B',
    Category: 'CNDV biện chứng'
  },
  {
    QuestionId: 3,
    QuestionText: 'Vấn đề cơ bản lớn của mọi triết học, đặc biệt là triết học hiện đại là gì?',
    OptionA: 'Vấn đề mối quan hệ giữa tư duy và tồn tại (ý thức và vật chất)',
    OptionB: 'Vấn đề nguồn gốc xuất hiện của vũ trụ',
    OptionC: 'Vấn đề vị trí của con người trong thế giới động vật',
    OptionD: 'Vấn đề phát triển của các nền văn minh',
    CorrectAnswer: 'A',
    Category: 'Khái luận Triết học'
  },
  {
    QuestionId: 4,
    QuestionText: 'Theo quan điểm duy vật biện chứng, nguồn gốc tự nhiên của ý thức gồm:',
    OptionA: 'Bộ óc người và sự tác động của thế giới khách quan lên bộ óc người',
    OptionB: 'Lao động sản xuất và ngôn ngữ giao tiếp',
    OptionC: 'Giới tự nhiên và linh hồn vũ trụ',
    OptionD: 'Cảm giác chủ quan của cá nhân',
    CorrectAnswer: 'A',
    Category: 'Vật chất & Ý thức'
  },
  {
    QuestionId: 5,
    QuestionText: 'Nguồn gốc xã hội trực tiếp và quan trọng nhất quyết định sự ra đời của ý thức là:',
    OptionA: 'Lao động và ngôn ngữ',
    OptionB: 'Bộ óc người hoàn thiện',
    OptionC: 'Hoạt động nghệ thuật và tôn giáo',
    OptionD: 'Ý niệm tuyệt đối tha hóa',
    CorrectAnswer: 'A',
    Category: 'Vật chất & Ý thức'
  },
  {
    QuestionId: 6,
    QuestionText: 'Quy luật nào vạch ra NGUỒN GỐC và ĐỘNG LỰC cơ bản của sự vận động, phát triển?',
    OptionA: 'Quy luật chuyển hóa từ những sự thay đổi về lượng thành những thay đổi về chất',
    OptionB: 'Quy luật thống nhất và đấu tranh của các mặt đối lập (Quy luật mâu thuẫn)',
    OptionC: 'Quy luật phủ định của phủ định',
    OptionD: 'Quy luật quan hệ sản xuất phù hợp với trình độ phát triển của lực lượng sản xuất',
    CorrectAnswer: 'B',
    Category: 'Phép biện chứng'
  },
  {
    QuestionId: 7,
    QuestionText: 'Quy luật nào chỉ ra CÁCH THỨC của sự vận động và phát triển trong thế giới?',
    OptionA: 'Quy luật chuyển hóa từ những sự thay đổi về lượng thành những thay đổi về chất và ngược lại',
    OptionB: 'Quy luật mâu thuẫn',
    OptionC: 'Quy luật phủ định của phủ định',
    OptionD: 'Quy luật cơ sở hạ tầng quyết định kiến trúc thượng tầng',
    CorrectAnswer: 'A',
    Category: 'Phép biện chứng'
  },
  {
    QuestionId: 8,
    QuestionText: 'Quy luật nào chỉ ra KHUYNH HƯỚNG tiến lên theo đường xoáy ốc của sự phát triển?',
    OptionA: 'Quy luật phủ định của phủ định',
    OptionB: 'Quy luật lượng - chất',
    OptionC: 'Quy luật mâu thuẫn đối lập',
    OptionD: 'Quy luật đấu tranh giai cấp',
    CorrectAnswer: 'A',
    Category: 'Phép biện chứng'
  },
  {
    QuestionId: 9,
    QuestionText: 'Hình thức vận động nào là cao nhất và phức tạp nhất trong 5 hình thức vận động cơ bản của vật chất?',
    OptionA: 'Vận động sinh học',
    OptionB: 'Vận động xã hội',
    OptionC: 'Vận động hóa học',
    OptionD: 'Vận động cơ học',
    CorrectAnswer: 'B',
    Category: 'Vật chất & Ý thức'
  },
  {
    QuestionId: 10,
    QuestionText: 'Mối quan hệ biện chứng giữa vật chất và ý thức theo triết học Mác – Lênin là:',
    OptionA: 'Ý thức quyết định vật chất và sinh ra vật chất',
    OptionB: 'Vật chất quyết định ý thức; ý thức có tính độc lập tương đối và tác động trở lại vật chất thông qua hoạt động thực tiễn',
    OptionC: 'Vật chất và ý thức hoàn toàn độc lập, không tác động qua lại',
    OptionD: 'Ý thức tồn tại trước và chi phối giới tự nhiên',
    CorrectAnswer: 'B',
    Category: 'Vật chất & Ý thức'
  },
  {
    QuestionId: 11,
    QuestionText: 'Phạm trù nào dùng để chỉ những mối liên hệ bản chất, tất nhiên, phổ biến và lặp lại giữa các mặt, các yếu tố?',
    OptionA: 'Quy luật',
    OptionB: 'Hiện tượng',
    OptionC: 'Khả năng',
    OptionD: 'Ngẫu nhiên',
    CorrectAnswer: 'A',
    Category: 'Phép biện chứng'
  },
  {
    QuestionId: 12,
    QuestionText: 'Theo phép biện chứng duy vật, cái riêng và cái chung quan hệ với nhau như thế nào?',
    OptionA: 'Cái riêng chỉ tồn tại trong mối liên hệ với cái chung; cái chung chỉ tồn tại trong cái riêng và thông qua cái riêng',
    OptionB: 'Cái chung tồn tại độc lập bên ngoài cái riêng',
    OptionC: 'Cái riêng sinh ra cái chung một cách ngẫu nhiên',
    OptionD: 'Cái riêng và cái chung không có mối liên hệ bản chất',
    CorrectAnswer: 'A',
    Category: 'Cặp phạm trù'
  },
  {
    QuestionId: 13,
    QuestionText: 'Thực tiễn đóng vai trò gì đối với quá trình nhận thức của con người?',
    OptionA: 'Là cơ sở, động lực, mục đích của nhận thức và là tiêu chuẩn kiểm tra chân lý',
    OptionB: 'Chỉ là kết quả thụ động sau khi đã có nhận thức',
    OptionC: 'Không liên quan đến giai đoạn nhận thức lý tính',
    OptionD: 'Là công cụ thuần túy để giải trí',
    CorrectAnswer: 'A',
    Category: 'Nhận thức luận'
  },
  {
    QuestionId: 14,
    QuestionText: 'Giai đoạn nhận thức cảm tính bao gồm các hình thức cơ bản nào?',
    OptionA: 'Cảm giác, tri giác, biểu tượng',
    OptionB: 'Khái niệm, phán đoán, suy lý',
    OptionC: 'Cảm giác, khái niệm, thực nghiệm',
    OptionD: 'Tri giác, phán đoán, giả thuyết',
    CorrectAnswer: 'A',
    Category: 'Nhận thức luận'
  },
  {
    QuestionId: 15,
    QuestionText: 'Giai đoạn nhận thức lý tính (tư duy trừu tượng) bao gồm các hình thức nào?',
    OptionA: 'Khái niệm, phán đoán, suy lý (suy luận)',
    OptionB: 'Cảm giác, tri giác, biểu tượng',
    OptionC: 'Trực giác, cảm giác, biểu tượng',
    OptionD: 'Quan sát, biểu tượng, phán đoán',
    CorrectAnswer: 'A',
    Category: 'Nhận thức luận'
  },
  {
    QuestionId: 16,
    QuestionText: 'Lực lượng sản xuất trong phương thức sản xuất bao gồm những yếu tố cơ bản nào?',
    OptionA: 'Tư liệu sản xuất và Người lao động với kỹ năng, kinh nghiệm',
    OptionB: 'Quan hệ sở hữu và Quan hệ phân phối sản phẩm',
    OptionC: 'Công cụ lao động và Cơ sở hạ tầng',
    OptionD: 'Nhà máy, xí nghiệp và Cơ quan quản lý',
    CorrectAnswer: 'A',
    Category: 'CNDV Lịch sử'
  },
  {
    QuestionId: 17,
    QuestionText: 'Yếu tố nào đóng vai trò năng động nhất, cách mạng nhất trong lực lượng sản xuất?',
    OptionA: 'Công cụ lao động',
    OptionB: 'Đối tượng lao động',
    OptionC: 'Phương tiện vận chuyển',
    OptionD: 'Nhà kho bến bãi',
    CorrectAnswer: 'A',
    Category: 'CNDV Lịch sử'
  },
  {
    QuestionId: 18,
    QuestionText: 'Yếu tố nào giữ vai trò quyết định hàng đầu trong lực lượng sản xuất?',
    OptionA: 'Người lao động',
    OptionB: 'Công cụ lao động hiện đại',
    OptionC: 'Nguồn tài nguyên thiên nhiên',
    OptionD: 'Khoa học công nghệ thuần túy',
    CorrectAnswer: 'A',
    Category: 'CNDV Lịch sử'
  },
  {
    QuestionId: 19,
    QuestionText: 'Quan hệ sản xuất gồm 3 mặt: quan hệ sở hữu đối với TLSX, quan hệ tổ chức quản lý và:',
    OptionA: 'Quan hệ phân phối sản phẩm lao động',
    OptionB: 'Quan hệ chính trị - xã hội',
    OptionC: 'Quan hệ ngoại giao quốc tế',
    OptionD: 'Quan hệ tư tưởng giai cấp',
    CorrectAnswer: 'A',
    Category: 'CNDV Lịch sử'
  },
  {
    QuestionId: 20,
    QuestionText: 'Cơ sở hạ tầng của xã hội theo CNDV lịch sử là:',
    OptionA: 'Toàn bộ những quan hệ sản xuất hợp thành cơ cấu kinh tế của một xã hội nhất định',
    OptionB: 'Toàn bộ hệ thống giao thông, điện đường trường trạm',
    OptionC: 'Toàn bộ các tư tưởng chính trị và pháp quyền',
    OptionD: 'Nhà nước và các tổ chức tôn giáo',
    CorrectAnswer: 'A',
    Category: 'CNDV Lịch sử'
  },
  {
    QuestionId: 21,
    QuestionText: 'Kiến trúc thượng tầng của xã hội bao gồm:',
    OptionA: 'Hệ thống các hình thái ý thức xã hội cùng các thiết chế chính trị - xã hội tương ứng (Nhà nước, đảng phái...)',
    OptionB: 'Các công trình kiến trúc xây dựng và đô thị',
    OptionC: 'Toàn bộ cơ sở vật chất kỹ thuật của xã hội',
    OptionD: 'Cơ cấu giai cấp và tầng lớp lao động',
    CorrectAnswer: 'A',
    Category: 'CNDV Lịch sử'
  },
  {
    QuestionId: 22,
    QuestionText: 'Trong kiến trúc thượng tầng của xã hội có giai cấp đối kháng, yếu tố nào có quyền lực mạnh nhất?',
    OptionA: 'Nhà nước',
    OptionB: 'Tôn giáo',
    OptionC: 'Nghệ thuật',
    OptionD: 'Tổ chức công đoàn',
    CorrectAnswer: 'A',
    Category: 'CNDV Lịch sử'
  },
  {
    QuestionId: 23,
    QuestionText: 'Đấu tranh giai cấp giữ vai trò là động lực trực tiếp phát triển của:',
    OptionA: 'Các xã hội có đối kháng giai cấp',
    OptionB: 'Mọi hình thái kinh tế - xã hội trong lịch sử',
    OptionC: 'Chỉ riêng trong chủ nghĩa tư bản',
    OptionD: 'Xã hội cộng sản nguyên thủy',
    CorrectAnswer: 'A',
    Category: 'CNDV Lịch sử'
  },
  {
    QuestionId: 24,
    QuestionText: 'Nguyên nhân sâu xa dẫn đến sự ra đời của Nhà nước là:',
    OptionA: 'Sự phát triển của LLSX dẫn đến xuất hiện chế độ tư hữu và phân hóa giai cấp đối kháng',
    OptionB: 'Do ý muốn chủ quan của những vĩ nhân',
    OptionC: 'Do khế ước xã hội tự nguyện giữa các công dân',
    OptionD: 'Do mệnh lệnh của đấng tối cao',
    CorrectAnswer: 'A',
    Category: 'CNDV Lịch sử'
  },
  {
    QuestionId: 25,
    QuestionText: 'Theo C. Mác, trong tính hiện thực của nó, bản chất con người là:',
    OptionA: 'Tổng hòa những quan hệ xã hội',
    OptionB: 'Một thực thể sinh học tự nhiên thuần túy',
    OptionC: 'Sự tha hóa của ý niệm tuyệt đối',
    OptionD: 'Tập hợp của các bản năng sinh tồn',
    CorrectAnswer: 'A',
    Category: 'CNDV Lịch sử'
  },
  {
    QuestionId: 26,
    QuestionText: 'Lực lượng nào là chủ thể sáng tạo chân chính ra lịch sử nhân loại?',
    OptionA: 'Quần chúng nhân dân',
    OptionB: 'Các bậc vua chúa và tướng lĩnh',
    OptionC: 'Các nhà tư tưởng kiệt xuất',
    OptionD: 'Tầng lớp quý tộc',
    CorrectAnswer: 'A',
    Category: 'CNDV Lịch sử'
  },
  {
    QuestionId: 27,
    QuestionText: 'Mối quan hệ giữa Tồn tại xã hội và Ý thức xã hội là:',
    OptionA: 'Tồn tại xã hội quyết định ý thức xã hội; ý thức xã hội phản ánh và tác động trở lại tồn tại xã hội',
    OptionB: 'Ý thức xã hội quyết định hoàn toàn tồn tại xã hội',
    OptionC: 'Ý thức xã hội không có tính độc lập tương đối',
    OptionD: 'Tồn tại xã hội luôn luôn đi sau ý thức xã hội',
    CorrectAnswer: 'A',
    Category: 'CNDV Lịch sử'
  },
  {
    QuestionId: 28,
    QuestionText: 'Hình thái kinh tế - xã hội là một phạm trù của CNDVLS chỉ xã hội ở từng giai đoạn lịch sử nhất định với:',
    OptionA: 'Một kiểu QHSX đặc trưng phù hợp với trình độ LLSX nhất định và một KTTT tương ứng',
    OptionB: 'Một chế độ chính trị bất biến qua các thời kỳ',
    OptionC: 'Một trình độ kỹ thuật công nghệ biệt lập',
    OptionD: 'Một phong tục tập quán truyền thống',
    CorrectAnswer: 'A',
    Category: 'CNDV Lịch sử'
  },
  {
    QuestionId: 29,
    QuestionText: 'Sự phát triển của các hình thái kinh tế - xã hội được V.I. Lênin khẳng định là một quá trình:',
    OptionA: 'Lịch sử - tự nhiên',
    OptionB: 'Hoàn toàn ngẫu nhiên và hỗn loạn',
    OptionC: 'Tuân theo ý muốn chủ quan của người đứng đầu',
    OptionD: 'Sắp đặt tiền định của thần linh',
    CorrectAnswer: 'A',
    Category: 'CNDV Lịch sử'
  },
  {
    QuestionId: 30,
    QuestionText: 'Mục tiêu và giá trị nhân văn cao cả cốt lõi của chủ nghĩa Mác – Lênin là:',
    OptionA: 'Giải phóng giai cấp, giải phóng xã hội và giải phóng toàn diện con người',
    OptionB: 'Xây dựng trật tự phong kiến vững chắc',
    OptionC: 'Tối đa hóa lợi nhuận cho giai cấp tư sản',
    OptionD: 'Phát triển chủ nghĩa cá nhân vị kỷ',
    CorrectAnswer: 'A',
    Category: 'Khái luận Triết học'
  },
  {
    QuestionId: 31,
    QuestionText: 'Triết học ra đời từ những nguồn gốc cơ bản nào?',
    OptionA: 'Nguồn gốc nhận thức và nguồn gốc xã hội',
    OptionB: 'Nguồn gốc kinh tế và nguồn gốc quân sự',
    OptionC: 'Nguồn gốc tâm linh và nguồn gốc thần thoại',
    OptionD: 'Nguồn gốc sinh học và nguồn gốc tự nhiên',
    CorrectAnswer: 'A',
    Category: 'Khái luận Triết học'
  },
  {
    QuestionId: 32,
    QuestionText: 'Nhà triết học nào được xem là người sáng lập ra phép biện chứng duy tâm cổ điển Đức?',
    OptionA: 'G.W.F. Hêghen',
    OptionB: 'I. Cantơ',
    OptionC: 'L. Phoiơbắc',
    OptionD: 'J.G. Phíchtơ',
    CorrectAnswer: 'A',
    Category: 'Khái luận Triết học'
  },
  {
    QuestionId: 33,
    QuestionText: 'Tiền đề lý luận trực tiếp cho sự ra đời của triết học Mác là:',
    OptionA: 'Triết học cổ điển Đức, Kinh tế chính trị cổ điển Anh và Chủ nghĩa xã hội không tưởng Pháp',
    OptionB: 'Triết học Khai sáng Pháp và triết học Ấn Độ cổ đại',
    OptionC: 'Thần học Kitô giáo và khoa học tự nhiên thời kỳ Phục hưng',
    OptionD: 'Chủ nghĩa thực chứng và chủ nghĩa hiện sinh',
    CorrectAnswer: 'A',
    Category: 'Khái luận Triết học'
  },
  {
    QuestionId: 34,
    QuestionText: 'Không gian và thời gian theo quan điểm triết học Mác – Lênin là:',
    OptionA: 'Hình thức tồn tại của vật chất đang vận động',
    OptionB: 'Khái niệm thuần túy do trí tưởng tượng của con người tạo ra',
    OptionC: 'Thực thể độc lập tồn tại bên ngoài thế giới vật chất',
    OptionD: 'Biểu hiện của cảm giác chủ quan của con người',
    CorrectAnswer: 'A',
    Category: 'Vật chất & Ý thức'
  },
  {
    QuestionId: 35,
    QuestionText: 'Thuộc tính phổ biến nhất của mọi dạng vật chất theo định nghĩa của Lênin là:',
    OptionA: 'Tồn tại khách quan ở bên ngoài và độc lập với ý thức con người',
    OptionB: 'Khối lượng và thể tích cụ thể',
    OptionC: 'Có thể quan sát trực tiếp bằng mắt thường',
    OptionD: 'Luôn luôn đứng im tuyệt đối',
    CorrectAnswer: 'A',
    Category: 'CNDV biện chứng'
  },
  {
    QuestionId: 36,
    QuestionText: 'Tính chất cơ bản của mối liên hệ phổ biến trong phép biện chứng duy vật gồm:',
    OptionA: 'Tính khách quan, tính phổ biến và tính đa dạng phong phú',
    OptionB: 'Tính chủ quan, tính ngẫu nhiên và tính tạm thời',
    OptionC: 'Tính trừu tượng, tính bất biến và tính cục bộ',
    OptionD: 'Tính định mệnh và tính thần bí',
    CorrectAnswer: 'A',
    Category: 'Phép biện chứng'
  },
  {
    QuestionId: 37,
    QuestionText: 'Theo phép biện chứng duy vật, phát triển là:',
    OptionA: 'Quá trình vận động tiến lên từ thấp đến cao, từ đơn giản đến phức tạp, từ kém hoàn thiện đến hoàn thiện hơn',
    OptionB: 'Sự tăng giảm đơn thuần về lượng của sự vật',
    OptionC: 'Sự lặp lại nguyên xi chu trình cũ theo vòng tròn khép kín',
    OptionD: 'Sự di chuyển vị trí đơn thuần trong không gian',
    CorrectAnswer: 'A',
    Category: 'Phép biện chứng'
  },
  {
    QuestionId: 38,
    QuestionText: 'Cặp phạm trù nào phản ánh mối quan hệ giữa cái làm nảy sinh sự vật với cái xuất hiện do cái khác sinh ra?',
    OptionA: 'Nguyên nhân và Kết quả',
    OptionB: 'Bản chất và Hiện tượng',
    OptionC: 'Nội dung và Hình thức',
    OptionD: 'Khả năng và Hiện thực',
    CorrectAnswer: 'A',
    Category: 'Cặp phạm trù'
  },
  {
    QuestionId: 39,
    QuestionText: 'Phạm trù nào dùng để chỉ tổng thể tất cả các mặt, các yếu tố tạo nên sự vật?',
    OptionA: 'Nội dung',
    OptionB: 'Hình thức',
    OptionC: 'Bản chất',
    OptionD: 'Hiện tượng',
    CorrectAnswer: 'A',
    Category: 'Cặp phạm trù'
  },
  {
    QuestionId: 40,
    QuestionText: 'Trong mối quan hệ giữa nội dung và hình thức theo phép biện chứng duy vật:',
    OptionA: 'Nội dung quyết định hình thức; hình thức tác động trở lại nội dung',
    OptionB: 'Hình thức quyết định hoàn toàn nội dung',
    OptionC: 'Nội dung và hình thức luôn tách rời nhau',
    OptionD: 'Hình thức luôn luôn bất biến trước mọi sự biến đổi của nội dung',
    CorrectAnswer: 'A',
    Category: 'Cặp phạm trù'
  },
  {
    QuestionId: 41,
    QuestionText: 'Trong quy luật lượng - chất, "Độ" là phạm trù chỉ:',
    OptionA: 'Khoảng giới hạn mà trong đó sự thay đổi về lượng chưa làm thay đổi căn bản về chất của sự vật',
    OptionB: 'Thời điểm chất cũ mất đi và chất mới ra đời',
    OptionC: 'Điểm tột cùng của sự biến đổi về lượng',
    OptionD: 'Trạng thái đứng im vĩnh viễn của sự vật',
    CorrectAnswer: 'A',
    Category: 'Phép biện chứng'
  },
  {
    QuestionId: 42,
    QuestionText: '"Bước nhảy" trong quy luật lượng - chất là:',
    OptionA: 'Giai đoạn chuyển hóa cơ bản về chất của sự vật do những thay đổi về lượng trước đó gây nên',
    OptionB: 'Sự tăng lên đột ngột về khối lượng vật lý',
    OptionC: 'Sự thay đổi ngẫu nhiên không có tính quy luật',
    OptionD: 'Quá trình lùi lại trạng thái ban đầu',
    CorrectAnswer: 'A',
    Category: 'Phép biện chứng'
  },
  {
    QuestionId: 43,
    QuestionText: 'Mặt đối lập trong quy luật mâu thuẫn là những mặt:',
    OptionA: 'Có những đặc điểm, thuộc tính, khuynh hướng phát triển trái ngược nhau cùng tồn tại trong một chỉnh thể',
    OptionB: 'Hoàn toàn tách biệt và không có quan hệ với nhau',
    OptionC: 'Luôn triệt tiêu nhau ngay lập tức khi xuất hiện',
    OptionD: 'Chỉ xuất hiện trong tư duy con người',
    CorrectAnswer: 'A',
    Category: 'Phép biện chứng'
  },
  {
    QuestionId: 44,
    QuestionText: '"Phủ định biện chứng" có hai đặc trưng cơ bản là:',
    OptionA: 'Tính khách quan và tính kế thừa',
    OptionB: 'Tính chủ quan và tính xóa bỏ sạch trơn',
    OptionC: 'Tính ngẫu nhiên và tính bất định',
    OptionD: 'Tính cô lập và tính thụ động',
    CorrectAnswer: 'A',
    Category: 'Phép biện chứng'
  },
  {
    QuestionId: 45,
    QuestionText: 'Con đường biện chứng của sự nhận thức chân lý theo V.I. Lênin là:',
    OptionA: 'Từ trực quan sinh động đến tư duy trừu tượng, và từ tư duy trừu tượng đến thực tiễn',
    OptionB: 'Từ tư duy trừu tượng đến trực quan sinh động, rồi quay về đức tin',
    OptionC: 'Từ cảm giác ngẫu nhiên đến giả thuyết khoa học trừu tượng',
    OptionD: 'Từ quan sát thụ động đến kết luận chân lý tuyệt đối',
    CorrectAnswer: 'A',
    Category: 'Nhận thức luận'
  },
  {
    QuestionId: 46,
    QuestionText: 'Tiêu chuẩn khách quan duy nhất để kiểm nghiệm chân lý của nhận thức là:',
    OptionA: 'Thực tiễn',
    OptionB: 'Ý kiến của số đông quần chúng',
    OptionC: 'Sự đồng thuận của các nhà bác học',
    OptionD: 'Tính logic nội tại của tư duy',
    CorrectAnswer: 'A',
    Category: 'Nhận thức luận'
  },
  {
    QuestionId: 47,
    QuestionText: 'Quan hệ sản xuất được hình thành do:',
    OptionA: 'Tính chất khách quan của trình độ phát triển lực lượng sản xuất quy định',
    OptionB: 'Ý muốn chủ quan của giai cấp thống trị',
    OptionC: 'Mệnh lệnh hành chính của nhà nước',
    OptionD: 'Sự thỏa thuận tự do của các cá nhân',
    CorrectAnswer: 'A',
    Category: 'CNDV Lịch sử'
  },
  {
    QuestionId: 48,
    QuestionText: 'Quy luật xã hội nào giữ vai trò là quy luật phổ biến chi phối toàn bộ tiến trình lịch sử loài người?',
    OptionA: 'Quy luật quan hệ sản xuất phù hợp với trình độ phát triển của lực lượng sản xuất',
    OptionB: 'Quy luật cung cầu kinh tế thị trường',
    OptionC: 'Quy luật đào thải tự nhiên trong xã hội',
    OptionD: 'Quy luật tuần hoàn của các nền văn minh',
    CorrectAnswer: 'A',
    Category: 'CNDV Lịch sử'
  },
  {
    QuestionId: 49,
    QuestionText: 'Trong xã hội có giai cấp, cơ sở kinh tế của sự phân chia giai cấp là:',
    OptionA: 'Chế độ chiếm hữu tư nhân về tư liệu sản xuất',
    OptionB: 'Sự khác biệt về mức độ thông minh và thể lực',
    OptionC: 'Sự khác biệt về tôn giáo và văn hóa',
    OptionD: 'Sự phân công lao động tự nhiên theo giới tính',
    CorrectAnswer: 'A',
    Category: 'CNDV Lịch sử'
  },
  {
    QuestionId: 50,
    QuestionText: 'Đỉnh cao của cuộc đấu tranh giai cấp trong lịch sử xã hội là:',
    OptionA: 'Cách mạng xã hội',
    OptionB: 'Đàm phán hòa giải',
    OptionC: 'Cải cách từng phần',
    OptionD: 'Bãi công kinh tế tự phát',
    CorrectAnswer: 'A',
    Category: 'CNDV Lịch sử'
  },
  {
    QuestionId: 51,
    QuestionText: 'Nhà nước đầu tiên trong lịch sử loài người là:',
    OptionA: 'Nhà nước chiếm hữu nô lệ',
    OptionB: 'Nhà nước phong kiến',
    OptionC: 'Nhà nước tư sản',
    OptionD: 'Nhà nước cộng hòa nguyên thủy',
    CorrectAnswer: 'A',
    Category: 'CNDV Lịch sử'
  },
  {
    QuestionId: 52,
    QuestionText: 'Theo chủ nghĩa duy vật lịch sử, bản chất của Nhà nước là:',
    OptionA: 'Một tổ chức quyền lực chính trị mang bản chất của giai cấp thống trị xã hội',
    OptionB: 'Cơ quan đại diện công tâm cho lợi ích của tất cả mọi người',
    OptionC: 'Công cụ điều hòa lợi ích giai cấp nhằm xóa bỏ xung đột',
    OptionD: 'Một thực thể siêu nhiên bảo trợ cộng đồng',
    CorrectAnswer: 'A',
    Category: 'CNDV Lịch sử'
  },
  {
    QuestionId: 53,
    QuestionText: 'Ý thức xã hội thông thường khác với ý thức lý luận ở chỗ:',
    OptionA: 'Phản ánh sinh động, trực tiếp đời sống hàng ngày nhưng chưa được hệ thống hóa, khái quát hóa',
    OptionB: 'Luôn luôn đạt tới mức độ chân lý khoa học sâu sắc',
    OptionC: 'Tách rời hoàn toàn khỏi thực tiễn sản xuất',
    OptionD: 'Chỉ tồn tại ở các nhà khoa học',
    CorrectAnswer: 'A',
    Category: 'CNDV Lịch sử'
  },
  {
    QuestionId: 54,
    QuestionText: 'Hệ tư tưởng là gì?',
    OptionA: 'Giai đoạn nhận thức lý luận phản ánh lợi ích của một giai cấp nhất định một cách có hệ thống',
    OptionB: 'Tâm lý xã hội tự phát của quần chúng',
    OptionC: 'Các phong tục tập quán truyền thống lâu đời',
    OptionD: 'Những ảo tưởng tôn giáo thuần túy',
    CorrectAnswer: 'A',
    Category: 'CNDV Lịch sử'
  },
  {
    QuestionId: 55,
    QuestionText: 'Vai trò của cá nhân kiệt xuất (lãnh tụ) đối với tiến trình lịch sử là:',
    OptionA: 'Định hướng, dẫn dắt và tổ chức phong trào của quần chúng nhân dân phù hợp với quy luật khách quan',
    OptionB: 'Một mình sáng tạo ra lịch sử mà không cần đến quần chúng',
    OptionC: 'Quyết định hoàn toàn chiều hướng phát triển bất chấp quy luật',
    OptionD: 'Không có vai trò gì trong sự biến đổi của xã hội',
    CorrectAnswer: 'A',
    Category: 'CNDV Lịch sử'
  }
];

async function findAll() {
  try {
    const pool = await getPool();
    const result = await pool.request().query('SELECT QuestionId, QuestionText, OptionA, OptionB, OptionC, OptionD, CorrectAnswer, Difficulty, Category FROM Questions ORDER BY QuestionId');
    if (result.recordset && result.recordset.length > 0) {
      return result.recordset;
    }
  } catch (error) {
    console.warn('Could not query Questions from database, using fallback:', error.message);
  }
  return TEST_QUESTIONS_10;
}

async function findById(questionId) {
  try {
    const pool = await getPool();
    const result = await pool.request()
      .input('questionId', questionId)
      .query('SELECT QuestionId, QuestionText, OptionA, OptionB, OptionC, OptionD, CorrectAnswer, Difficulty, Category FROM Questions WHERE QuestionId = @questionId');
    if (result.recordset && result.recordset[0]) {
      return result.recordset[0];
    }
  } catch (error) {
    console.warn('Could not query Question by ID from database, checking fallback:', error.message);
  }
  return TEST_QUESTIONS_10.find((q) => q.QuestionId === Number(questionId)) || null;
}

async function getRandomQuestion(excludeIds = []) {
  const all = await findAll();
  const available = all.filter((q) => !excludeIds.includes(q.QuestionId));
  const pool = available.length > 0 ? available : all;
  const randomIndex = Math.floor(Math.random() * pool.length);
  return pool[randomIndex];
}

module.exports = { findAll, findById, getRandomQuestion, TEST_QUESTIONS_10, ORIGINAL_PHILOSOPHY_QUESTIONS, DEFAULT_PHILOSOPHY_QUESTIONS: TEST_QUESTIONS_10 };

