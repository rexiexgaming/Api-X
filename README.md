# minia-portal-api

API صغير بـ Node/Express بيلف على بوابة ابن الهيثم (جامعة المنيا) ويجمّع ردودها في رد واحد نضيف.

مش تابع للجامعة ولا لأي جهة رسمية. البوابة نفسها بتقول إن ده نظام إدارة شئون الطلاب، والـAPI ده مجرد طبقة فوق نداءاتها.

## بيعمل إيه

| Endpoint | بياخد | بيرجع |
|---|---|---|
| `POST /api/results` | الرقم القومي (والباسورد اختياري) | الاسم والكلية والسنة + كل سنة دراسية بموادها ودرجاتها ومجموعها ونسبتها |
| `POST /api/profile` | الرقم القومي + الباسورد | البيانات الشخصية، التواصل، ولي الأمر، الثانوية |
| `GET /api/health` | — | حالة السيرفر |

وفيه صفحة تجربة على `/` بتستخدم الـendpointين من المتصفح.

## بيعمل إيه بالظبط على البوابة

كل طلب بيعمل الخطوات دي من الأول للآخر وبعدين بيقفل:

1. `POST /Portallogin` — `UserName` و `Password` (البوابة بتقبل الرقم القومي في الخانتين لأغلب الطلبة) → بيرجع كوكي `PortalStudentUserID`.
2. `POST /PortalgetJCI` — كل نداء فيها `param0` (الكلاس) و `param1` (الميثود) و `param2` (JSON نص).

| # | param0 | param1 | param2 | بيرجع |
|---|---|---|---|---|
| 1 | `Portal.General` | `GetStudentPortalData` | `{"UserID":""}` | الاسم، الصورة، الكلية، السنة، `UUID`، `ScopeUUID` |
| 2 | `Portal.Results` | `GetAllResults` | `{"UUID":"..."}` | كل السنين مرة واحدة |
| 3 | `Portal.StudentsPortal` | `GetPortaStudentPersonal` | `{"Other":"1","UUID":"...","ScopeUUID":"...","Year":"..."}` | الاسم، الكود، الجنس، الجنسية، الميلاد، الرقم القومي، الأب والأم |
| 4 | `Portal.StudentsPortal` | `GetPortalContact` | نفس الباراميترز | الموبايل، التليفون، العنوان، المدينة، الإيميل |
| 5 | `Portal.StudentsPortal` | `GetPortalGuardian` | نفس الباراميترز | بيانات ولي الأمر |
| 6 | `Portal.StudentsPortal` | `GetPortalQualification` | نفس الباراميترز | الثانوية، المدرسة، النسبة، رقم الجلوس |

`Portal.Results/GetOldResult` **مش** مستخدم: متعطّل على البوابة (`Active=0`) وبيرجع 400 دايمًا. `GetAllResults` هو اللي بيرجع السنين القديمة والجديدة مع بعض.

## عقد الـAPI

### `POST /api/results`

```json
{ "nationalId": "30000000000000", "password": "اختياري" }
```

لو الباسورد مش مبعوت، الـAPI بيستخدم الرقم القومي نفسه (زي ما البوابة بتعمل).

الرد:

```json
{
  "student": { "name": "…", "faculty": "كلية الطب", "studyYear": "ثانية-كلية الطب", "academicYear": "2026" },
  "years": [
    { "year": 2026, "scopeName": "ثانية-كلية الطب", "announced": false,
      "message": "النتيجة لم تعلن بعد", "summary": { "courses": 0 }, "cumulative": [], "courses": [] },
    { "year": 2025, "scopeName": "أولى-كلية الطب", "announced": true, "message": null,
      "summary": { "courses": 7, "total": 759, "max": 848, "percentage": 89.5, "grade": null, "computed": true },
      "cumulative": [],
      "courses": [
        { "name": "مبادئ دراسة الطب", "group": null, "total": 22, "max": 22, "percentage": 100,
          "grade": "ممتاز", "passed": true, "examTurn": "دور أول",
          "parts": [ { "name": "مبادئ دراسة الطب", "semester": null, "degrees": [22], "maxes": [22], "degreeTypes": ["1"], "max": 22 } ] }
      ] }
  ],
  "generatedAt": "2025-12-18T00:00:00.000Z"
}
```

نقط مهمة في الرد:

- `announced` = فيه مواد فعلًا ولا السنة لسه معلنة. لما تكون `false`، `message` فيها نص البوابة.
- `summary.total` و `percentage`: البوابة بترجعهم لبعض السنين بس. لو مرجعتهمش، الـAPI بيجمعهم من درجات المواد وبيحط `computed: true`. لو `computed: false` يبقى دي أرقام البوابة نفسها.
- `summary.max` دايمًا محسوب من مجموع `max` بتاع المواد (البوابة مش بترجعه).
- `parts[].maxes` = الحد الأقصى لكل نوع درجة جوه الجزء (البوابة بترجعهم string مفصول بـ`|`).
- **GPA مش موجود**، لأن البوابة مبتديهوش. الـAPI مش بيخترعه.

### `POST /api/profile`

```json
{ "nationalId": "30000000000000", "password": "..." }
```

الباسورد إجباري هنا. الرد يجمع النداء العام مع أقسام البروفايل الأربعة (بعد شيل حقل `Password`):

- `student`: نتيجة `Portal.General / GetStudentPortalData` — الاسم، الصورة، الكلية، السنة، ومعرّفات الجلسة الداخلية.

- `personal`: `Name`, `Code`, `RelegionName`, `GenderName`, `NationalityName`, `BirthDate`, `BirthPalceName`, `ID_TypeName`, `NationalID`, `ID_Date`, `ID_PlaceName`, `Father_Name`, `Mother_Name`, `Status`, `AcceptanceType`, `EnterYear`, `GradYear`, `BloodTypeName`, `Sports`, `MedicalExamination`, `Notes`, `ImgUrl`
- `contact`: `Mobile`, `Home_Tel`, `Fax`, `Address`, `BuildingNum`, `ApartmentNum`, `CityName`, `EMail`, `MailBox`, `MailCode`
- `guardian`: `GuardianName`, `GuardianNationality`, `RelationName`, `GuardianAddress`, `GuardianCity`, `GuardianMobile`, `GuardianHome_Tel`, `GuardianEMail`, `GuardianFax`, `Job_Title`, `Work_Plac`
- `qualification`: `PrevQualificationName`, `Institute`, `Percent`, `Total`, `GradYear`, `SeatNumber`

البوابة بترجع الأقسام دي كـarray فيه عنصر واحد، والـAPI بيفكها لـobject.

## الأخطاء

| HTTP | code | معناها |
|---|---|---|
| 400 | `BAD_INPUT` | الرقم مش 14 رقم، أو body مش JSON |
| 400 | `PASSWORD_REQUIRED` | طلب بروفايل من غير باسورد |
| 401 | `AUTH_FAILED` | البوابة رفضت الدخول (الرقم مش مسجل أو الباسورد غلط). نص البوابة في `portalMessage` |
| 401 | `BAD_API_KEY` | مفتاح `x-api-key` غلط (لو `API_KEY` متظبط) |
| 429 | `RATE_LIMITED` | تعديت حد المعدل. `Retry-After` بالسيكوند |
| 502 | `PORTAL_REJECTED` | البوابة رجعت رد مش مفهوم أو رفضت النداء |
| 504 | `NETWORK` | مفيش وصول للبوابة |

## التشغيل

محتاج Node 18.17 أو أحدث.

```bash
npm install
cp .env.example .env
npm start
```

بعدها افتح <http://127.0.0.1:3000> للواجهة، أو نادي الـAPI:

```bash
curl -s -X POST http://127.0.0.1:3000/api/results \
  -H 'content-type: application/json' \
  -d '{"nationalId":"<الرقم القومي>"}'
```

## الإعدادات

| المتغير | الافتراضي | بيعمل إيه |
|---|---|---|
| `HOST` | `127.0.0.1` | عنوان الاستماع. `127.0.0.1` = جهازك بس |
| `PORT` | `3000` | البورت |
| `API_KEY` | فاضي | لو متظبط، كل طلب لازم يبعت هيدر `x-api-key` بنفس القيمة |
| `PORTAL_BASE` | `http://stda.minia.edu.eg` | عنوان البوابة |
| `PORTAL_TIMEOUT_MS` | `25000` | مهلة الوصول للبوابة |
| `RATE_WINDOW_MS` | `300000` | طول نافذة حد المعدل |
| `RATE_MAX` | `30` | أقصى عدد طلبات في النافذة لكل IP |

## اللي الـAPI مش بيعمله

- مفيش تخزين ولا كاش: مفيش داتابيز، مفيش ملفات، مفيش حفظ لنتايج. كل طلب بيخلص وبينسى.
- مفيش تسجيل للأرقام القومية أو الباسوردات في اللوج.
- مفيش endpoint للبحث أو التجميع (bulk / enumeration).
- الباسورد اللي البوابة بترجعه في `GetPortaStudentPersonal` بيتشال قبل ما الرد يطلع.

## الاختبار

```bash
npm test
```

بيشتغل على بوابة وهمية (`test/mock-portal.js`) بنفس شكل ردود البوابة، مش على بوابة الجامعة.

## حاجات لازم تكون عارفها قبل ما تستخدمه

1. **البوابة على HTTP مش HTTPS.** يعني الرقم القومي والباسورد بيمشوا على الشبكة غير مشفرين. ده عيب في البوابة نفسها، مش في الـAPI، بس أي حد على نفس الشبكة يقدر يشوفهم.
2. **البوابة بترجع الباسورد نص صريح** في نداء البيانات الشخصية. ده سبب كافي إنك متبعتش بروفايل حد لحد.
3. **الرقم القومي هو نفسه الباسورد** لأغلب الطلبة (اللي عمرهم مغيّرش الباسورد). يعني أي API بياخد الرقم لوحده ويرجع بروفايل = أي حد يعرف رقم حد يقدر يقرا عنوانه وتليفونه. عشان كده:
   - `/api/profile` بيطلب الباسورد صريح ومش بيشتغل من غيرها.
   - السيرفر بيسمع على `127.0.0.1` افتراضيًا، يعني مقفول على جهازك.
   - فيه حد معدل لكل IP.
4. **لو خليت ده خدمة عامة بترجع بيانات ناس تانية، ده بيتحول من أداة شخصية لاختراق خصوصية.** النتايج نفسها ممكن تكون معروفة للترتيب، لكن العنوان والتليفون وولي الأمر مش حاجة حد بيتناقش فيها. الأداة دي اتعملت لصاحب الحساب يشوف بياناته.
5. **الـAPI بيقرا البوابة وقت الطلب، فلو البوابة واقعة أو بطيئة، الـAPI بيبطأ أو بيرجع 504.** مفيش كاش عمدًا.

## الملفات

```
server.js              السيرفر والراوتس وحد المعدل
src/portal.js          عميل البوابة (login + PortalgetJCI)
src/service.js         تجميع الردود وحساب المجاميع
public/index.html      صفحة التجربة
test/mock-portal.js    بوابة وهمية بنفس شكل الردود
test/smoke.js          اختبارات على البوابة الوهمية
```
