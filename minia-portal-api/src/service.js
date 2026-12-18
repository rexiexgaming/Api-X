'use strict';

const { login, jci, clean, PortalError } = require('./portal');

// أي مفتاح باسورد راجع من البوابة بيتشال قبل ما الرد يطلع
const SECRET_KEY = /^(password|pass|pwd|passwordhash)$/i;

function scrub(value) {
  if (Array.isArray(value)) return value.map(scrub);
  if (value && typeof value === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      if (SECRET_KEY.test(k)) continue;
      out[k] = scrub(v);
    }
    return out;
  }
  return value;
}

function txt(v) {
  if (v === null || v === undefined) return null;
  const s = String(v).replace(/\s+/g, ' ').trim();
  return s || null;
}

function num(v) {
  if (v === null || v === undefined || v === '') return null;
  const n = Number.parseFloat(String(v).replace(/[^\d.\-]/g, ''));
  return Number.isFinite(n) ? n : null;
}

function arr(v) {
  if (Array.isArray(v)) return v;
  if (v === null || v === undefined || v === '') return [];
  return String(v).split('|');
}

function isPassed(flag) {
  if (flag === true || flag === 1) return true;
  if (flag === false || flag === 0) return false;
  const s = String(flag || '').trim().toLowerCase();
  if (s === 'true' || s === '1') return true;
  if (s === 'false' || s === '0') return false;
  if (/ناجح/.test(s)) return true;
  if (/راسب/.test(s)) return false;
  return null;
}

function mapPart(part) {
  const maxes = arr(part.DegreesMax).map(num).filter((v) => v !== null);
  return {
    name: txt(part.CoursePartName),
    semester: txt(part.SemasterName),
    degrees: arr(part.Degrees).map(num),
    maxes,
    degreeTypes: arr(part.DegreesType).map(txt),
    max: maxes.length ? Math.round(maxes.reduce((a, b) => a + b, 0) * 100) / 100 : null,
  };
}

function mapCourse(course) {
  const total = num(course.Total);
  const parts = Array.isArray(course.Parts) ? course.Parts.map(mapPart) : [];
  // البوابة بترجع Max على مستوى المادة. لو مش موجود، بنجمعه من أجزاء المادة الوحيدة
  let max = num(course.Max);
  if (max === null && parts.length === 1) max = parts[0].max;
  const name = [txt(course.CourseName), txt(course.CourseOptionalName)].filter(Boolean).join(' - ') || null;
  return {
    name,
    group: txt(course.GroupName),
    total,
    max,
    percentage: total !== null && max ? Math.round((total / max) * 1000) / 10 : null,
    grade: txt(course.GradeName),
    passed: isPassed(course.SuccessFlag),
    examTurn: txt(course.ExamTurnName),
    parts,
  };
}

const round2 = (n) => Math.round(n * 100) / 100;

function mapYear(entry) {
  const ds = entry && Array.isArray(entry.ds) ? entry.ds : [];
  const yearEntry = ds[0] || null;
  const rawCourses = yearEntry && Array.isArray(yearEntry.StudyYearCourses) ? yearEntry.StudyYearCourses : [];
  const courses = rawCourses.map(mapCourse);

  let sumTotal = 0;
  let sumMax = 0;
  for (const c of courses) {
    if (c.total !== null && c.max) { sumTotal += c.total; sumMax += c.max; }
  }

  const portalTotal = num(yearEntry && yearEntry.Total);
  const portalPercent = num(yearEntry && yearEntry.Percent);

  return {
    year: entry && entry.Year != null ? (Number(entry.Year) || entry.Year) : (yearEntry && yearEntry.AcadYear) || null,
    scopeName: txt(entry && entry.ScopeName),
    announced: courses.length > 0,
    message: clean(entry && entry.Massage) || null,
    summary: {
      courses: courses.length,
      total: portalTotal !== null ? portalTotal : round2(sumTotal),
      max: round2(sumMax) || null,
      percentage: portalPercent !== null
        ? portalPercent
        : (sumMax ? Math.round((sumTotal / sumMax) * 1000) / 10 : null),
      grade: txt(yearEntry && yearEntry.GradeName),
      // true = البوابة مكتبتش المجموع/النسبة، فالـAPI حسبهم من درجات المواد
      computed: portalTotal === null,
    },
    cumulative: Array.isArray(yearEntry && yearEntry.CumulativeData)
      ? yearEntry.CumulativeData.map((c) => ({
        grade: txt(c.CumulativeGradname),
        total: num(c.CumulativeTotal),
        percentage: num(c.CumulativePercentage),
        honours: txt(c.Honours),
      }))
      : [],
    courses,
  };
}

// نتايج: الرقم القومي لوحده كفاية (البوابة بتقبل الرقم في الخانتين)
async function getResults(nationalId, password) {
  const session = await login(nationalId, password || nationalId);
  const student = first(await jci(session.cookie, 'Portal.General', 'GetStudentPortalData', { UserID: '' }));
  if (!student || !student.UUID) {
    throw new PortalError('البوابة رجعت رد غير متوقع لبيانات الطالب', { code: 'PORTAL_REJECTED' });
  }
  const years = await jci(session.cookie, 'Portal.Results', 'GetAllResults', { UUID: student.UUID });
  return {
    student: {
      name: txt(student.StdName),
      faculty: txt(student.Collage),
      studyYear: txt(student.StudyYear),
      academicYear: txt(student.Year),
    },
    years: Array.isArray(years) ? years.map(mapYear) : [],
    generatedAt: new Date().toISOString(),
  };
}

// البوابة بترجع البروفايل كـarray فيه عنصر واحد
function first(value) {
  return Array.isArray(value) ? (value[0] || null) : value;
}

// بروفايل: لازم الرقم + الباسورد مع بعض
async function getProfile(nationalId, password) {
  const session = await login(nationalId, password);
  const general = first(await jci(session.cookie, 'Portal.General', 'GetStudentPortalData', { UserID: '' }));
  if (!general || !general.UUID) {
    throw new PortalError('البوابة رجعت رد غير متوقع لبيانات الطالب', { code: 'PORTAL_REJECTED' });
  }
  const params = { Other: '1', UUID: general.UUID, ScopeUUID: general.ScopeUUID, Year: String(general.Year || '') };
  // تسلسلي مش متوازي: البوابة ASP.NET وسيشن الطالب بيتقفل على الطلب الواحد
  const personal = first(await jci(session.cookie, 'Portal.StudentsPortal', 'GetPortaStudentPersonal', params));
  const contact = first(await jci(session.cookie, 'Portal.StudentsPortal', 'GetPortalContact', params));
  const guardian = first(await jci(session.cookie, 'Portal.StudentsPortal', 'GetPortalGuardian', params));
  const qualification = first(await jci(session.cookie, 'Portal.StudentsPortal', 'GetPortalQualification', params));
  return scrub({
    student: general,
    personal,
    contact,
    guardian,
    qualification,
    generatedAt: new Date().toISOString(),
  });
}

module.exports = { getResults, getProfile, scrub, mapYear, mapCourse };
