'use strict';

const { startMock, TEST_ID } = require('./mock-portal');

(async () => {
  const mock = await startMock(0);
  process.env.PORTAL_BASE = 'http://127.0.0.1:' + mock.port;
  process.env.RATE_WINDOW_MS = '60000';
  process.env.RATE_MAX = '5';

  const app = require('../server');
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  const base = 'http://127.0.0.1:' + server.address().port;

  const post = async (path, body) => {
    const res = await fetch(base + path, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
    return { status: res.status, body: await res.json() };
  };

  let ok = true;
  const check = (name, cond, extra) => {
    console.log((cond ? 'PASS ' : 'FAIL ') + name + (cond ? '' : ' :: ' + JSON.stringify(extra)));
    if (!cond) ok = false;
  };

  const results = await post('/api/results', { nationalId: TEST_ID });
  check('results 200', results.status === 200, results);
  check('returns two years', results.body.years && results.body.years.length === 2, results.body);
  const y2025 = results.body.years.find((y) => y.year === 2025);
  check('2025 has 7 courses', !!y2025 && y2025.courses.length === 7, y2025 && y2025.courses.length);
  check('2025 total 759/848', !!y2025 && y2025.summary.total === 759 && y2025.summary.max === 848, y2025 && y2025.summary);
  check('2025 percentage 89.5', !!y2025 && y2025.summary.percentage === 89.5, y2025 && y2025.summary);
  check('summary marked computed', !!y2025 && y2025.summary.computed === true, y2025 && y2025.summary);
  const y2026 = results.body.years.find((y) => y.year === 2026);
  check('2026 not announced', !!y2026 && y2026.announced === false && y2026.courses.length === 0, y2026);

  const profile = await post('/api/profile', { nationalId: TEST_ID, password: TEST_ID });
  check('profile 200', profile.status === 200, profile.status);
  check('profile has all four sections',
    !!(profile.body.personal && profile.body.contact && profile.body.guardian && profile.body.qualification),
    Object.keys(profile.body));
  const profileCalls = mock.getJciCalls().filter((call) => call.param0 === 'Portal.StudentsPortal');
  const expectedProfileParams = { Other: '1', UUID: '11111111-2222-3333-4444-555555555555', ScopeUUID: '66666666-7777-8888-9999-000000000000', Year: '2026' };
  check('profile made four detail calls', profileCalls.length === 4, profileCalls);
  check('profile detail params are correct', profileCalls.every((call) => JSON.stringify(call.params) === JSON.stringify(expectedProfileParams)), profileCalls);
  check('profile included general call', mock.getJciCalls().some((call) => call.param0 === 'Portal.General' && call.param1 === 'GetStudentPortalData'), mock.getJciCalls());
  check('password stripped', !/password/i.test(JSON.stringify(profile.body)), 'leak');

  const shortId = await post('/api/results', { nationalId: '123' });
  check('short id -> 400', shortId.status === 400, shortId);

  const unknown = await post('/api/results', { nationalId: '30001019999999' });
  check('unregistered id -> 401', unknown.status === 401, unknown);

  const noPassword = await post('/api/profile', { nationalId: TEST_ID });
  check('profile without password -> 400', noPassword.status === 400, noPassword);

  const limited = await post('/api/results', { nationalId: TEST_ID });
  check('rate limit -> 429', limited.status === 429, limited);

  server.close();
  await mock.close();
  console.log(ok ? '\nALL PASS' : '\nSOME CHECKS FAILED');
  process.exit(ok ? 0 : 1);
})().catch((err) => { console.error(err); process.exit(1); });
