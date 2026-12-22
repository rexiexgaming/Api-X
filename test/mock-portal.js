'use strict';

// بوابة وهمية بتقلد شكل ردود ابن الهيثم الحقيقية، عشان تختبر الـAPI من غير ما تلمس البوابة.
const http = require('node:http');

const TEST_ID = '30001011234567';
const COOKIE = 'PortalStudentUserID=TEST-TICKET-123';
let lastJciCalls = [];

const GENERAL = {
  StdName: 'طالب تجريبي',
  ImagePath: '/static/StudentImgs/' + TEST_ID + '.jpg',
  Collage: 'كلية الطب',
  StudyYear: 'ثانية-كلية الطب',
  UUID: '11111111-2222-3333-4444-555555555555',
  ScopeUUID: '66666666-7777-8888-9999-000000000000',
  Year: '2026',
  ID: TEST_ID,
};

function course(name, total, max, grade) {
  return {
    CourseName: name,
    Max: String(max),
    Total: String(total),
    GradeName: grade,
    SuccessFlag: '1',
    ExamTurnName: 'دور أول',
    Parts: [{ Degrees: [String(total)], DegreesMax: String(max), DegreesType: ['1'], CoursePartName: name, SemasterName: '' }],
  };
}

const RESULTS = [
  { Year: '2026', ScopeName: 'ثانية-كلية الطب', Massage: '<div> النتيجة لم تعلن بعد </div>', ds: [] },
  {
    Year: '2025',
    ScopeName: 'أولى-كلية الطب',
    Massage: '',
    ds: [{
      AcadYear: '2025',
      Total: '',
      Percent: '',
      GradeName: '',
      CumulativeData: [],
      StudyYearCourses: [
        course('مبادئ دراسة الطب', 22, 22, 'ممتاز'),
        course('مبادئ تشريح الأنسجة المجهرية', 153, 158, 'ممتاز'),
        course('مبادئ التشريح', 144, 158, 'جيد جداً'),
        course('الكيمياء الحيوية', 65, 75, 'جيد جداً'),
        course('وظائف الأعضاء', 144, 180, 'جيد'),
        course('الفيزياء الطبية', 156, 180, 'جيد جداً'),
        course('الإحصاء الحيوي', 75, 75, 'ممتاز'),
      ],
    }],
  },
];

const PERSONAL = {
  Name: 'طالب تجريبي',
  Code: '100100381',
  Relegion: 'مسلم',
  Gender: 'ذكر',
  Nationality: 'مصري',
  BirthDate: '2007-11-28',
  BirthPalce: 'المنيا',
  ID_Type: 'بطاقة تحقيق شخصية',
  NationalID: TEST_ID,
  ID_Date: '2022-05-01',
  ID_Place: 'المنيا',
  Father_Name: 'أب تجريبي',
  Mother_Name: 'أم تجريبية',
  Status: 'مستمر',
  AcceptanceType: 'عام',
  EnterYear: '2025',
  BloodType: 'O+',
  Sports: '0',
  MedicalExamination: '1',
  Notes: '',
  // البوابة بترجع الباسورد نص صريح هنا، والـAPI لازم يشيله
  Password: 'ShouldNeverLeaveTheServer',
};

const CONTACT = {
  Mobile: '01000000000',
  Home_Tel: '0800000000',
  Fax: '',
  Address: 'شارع تجريبي',
  BuildingNum: '1',
  ApartmentNum: '2',
  City: 'المنيا',
  EMail: 'student@example.edu.eg',
  MailBox: '',
  MailCode: '',
};

const GUARDIAN = {
  GuardianName: 'ولي أمر تجريبي',
  GuardianNationality: 'مصري',
  GuardianRelation: 'الأب',
  GuardianAddress: 'شارع تجريبي',
  GuardianCity: 'المنيا',
  GuardianMobile: '01100000000',
  GuardianHome_Tel: '',
  GuardianEMail: '',
  GuardianFax: '',
  GuardianJob_Title: 'موظف',
  GuardianWork_Place: 'شركة تجريبية',
};

const QUALIFICATION = {
  PrevQualification: 'الثانوية العامة',
  Institute: 'مدرسة تجريبية',
  Percent: '92.5',
  Total: '410',
  GradYear: '2025',
  SeatNumber: '123456',
};

const TABLE = {
  'Portal.General/GetStudentPortalData': GENERAL,
  'Portal.Results/GetAllResults': RESULTS,
  'Portal.StudentsPortal/GetPortaStudentPersonal': PERSONAL,
  'Portal.StudentsPortal/GetPortalContact': CONTACT,
  'Portal.StudentsPortal/GetPortalGuardian': GUARDIAN,
  'Portal.StudentsPortal/GetPortalQualification': QUALIFICATION,
};

function startMock(port = 0) {
  lastJciCalls = [];
  const server = http.createServer((req, res) => {
    let body = '';
    req.on('data', (chunk) => { body += chunk; });
    req.on('end', () => {
      const send = (status, obj, headers = {}) => {
        res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', ...headers });
        res.end(JSON.stringify(obj));
      };
      const form = new URLSearchParams(body);

      if (req.url === '/Portallogin') {
        if (form.get('UserName') === TEST_ID && form.get('Password') === TEST_ID) {
          return send(200, [{ Message: 'تم تسجيل الدخول بنجاح|', Link: '/' }], { 'set-cookie': COOKIE + '; path=/' });
        }
        return send(200, [{ Message: 'عفوآ هذا الرقم غير مسجل فى قاعدة البيانات يجب مراجعة قسم شئون الطلاب بالكلية|', Link: '' }]);
      }

      if (req.url === '/PortalgetJCI') {
        if (!String(req.headers.cookie || '').includes('PortalStudentUserID=')) {
          return send(401, { error: 'Invalid request' });
        }
        if (!String(req.headers['content-type'] || '').startsWith('application/x-www-form-urlencoded')) {
          return send(415, { error: 'Invalid content type' });
        }
        const key = form.get('param0') + '/' + form.get('param1');
        const payload = TABLE[key];
        if (!payload) return send(400, { error: 'Invalid request' });
        let params;
        try { params = JSON.parse(form.get('param2') || '{}'); } catch { return send(400, { error: 'Invalid request' }); }
        lastJciCalls.push({ param0: form.get('param0'), param1: form.get('param1'), params });
        return send(200, payload);
      }

      return send(404, { error: 'not found' });
    });
  });

  return new Promise((resolve) => {
    server.listen(port, '127.0.0.1', () => {
      resolve({
        port: server.address().port,
        close: () => new Promise((r) => server.close(r)),
        getJciCalls: () => lastJciCalls.slice(),
      });
    });
  });
}

if (require.main === module) {
  startMock(Number(process.env.MOCK_PORT || 4999)).then((s) => console.log('mock portal on http://127.0.0.1:' + s.port));
}

module.exports = { startMock, TEST_ID };
