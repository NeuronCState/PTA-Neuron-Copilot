const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');

const official = fs.readFileSync('PNC.user.js', 'utf8');
const beta = fs.readFileSync('PNC-2.2.0-beta.1.user.js', 'utf8');
assert.doesNotMatch(official, /pta-bank-answers|整理当前题集答案|pnc-question-bank-answers-v1/);
assert.match(beta, /id="pta-bank-answers"/);

const diagnostic = beta.slice(beta.indexOf('    var apiDiagnostics ='), beta.indexOf('    // Opt-in diagnostics:'));
const diagnosticContext = { Set, WeakMap, URL };
vm.createContext(diagnosticContext);
vm.runInContext(diagnostic, diagnosticContext);
assert.equal(diagnosticContext.apiDiagnosticTarget('/api/problem-sets/11/last-submissions?problemType=MULTIPLE_CHOICE', 'GET').structureOnly, undefined);
assert.equal(diagnosticContext.apiDiagnosticTarget('/api/problem-sets/11/last-submissions?problemType=MULTIPLE_CHOICE', 'GET').problemType, 'MULTIPLE_CHOICE');
assert.equal(diagnosticContext.apiDiagnosticTarget('/api/exams/901/valid-submissions?problemSetId=11', 'GET').structureOnly, undefined);
assert.equal(diagnosticContext.apiDiagnosticTarget('/api/exams/901/submissions/502', 'GET').structureOnly, true);
assert.equal(diagnosticContext.apiDiagnosticTarget('/api/exams/901/problem-sets/11/submissions?limit=200', 'GET').structureOnly, true);

const start = beta.indexOf('    // BEGIN question bank download beta');
const end = beta.indexOf('    // END question bank download beta');
const moduleSource = beta.slice(start, end);
assert.doesNotMatch(moduleSource, /standard-answers/);

function jsonResponse(data, status = 200) {
    const body = Buffer.from(data && data.raw ? data.raw : JSON.stringify(data));
    return {
        ok: status >= 200 && status < 300,
        status,
        redirected: false,
        url: '',
        body: {
            getReader() {
                let done = false;
                return {
                    async read() {
                        if (done) return { done: true };
                        done = true;
                        return { done: false, value: body };
                    },
                    async cancel() {}
                };
            }
        }
    };
}

function makeHarness(routes, pathname) {
    const requests = [];
    const downloads = [];
    const store = new Map();
    let lastBlob = null;
    const status = { textContent: '' };
    const scan = { disabled: true, addEventListener() {} };
    const answers = { disabled: true, addEventListener() {} };
    const stop = { hidden: true, addEventListener() {} };
    const elements = {
        'pta-bank-status': status,
        'pta-bank-scan': scan,
        'pta-bank-answers': answers,
        'pta-bank-stop': stop,
        'pta-bank-style': null
    };
    const context = {
        console, URL, AbortController, Date, JSON, Math, String, Number, Array, Object, Map, Set, Buffer, Uint8Array, TextDecoder, Blob,
        setTimeout, clearTimeout,
        toast() {}, log() {},
        GM_getValue: async key => store.has(key) ? store.get(key) : null,
        GM_setValue: async (key, value) => { store.set(key, value); },
        location: { origin: 'https://pintia.cn', pathname },
        document: {
            getElementById: id => elements[id] || null,
            createElement(tag) {
                if (tag === 'style') return { id: '', textContent: '' };
                if (tag === 'a') {
                    return {
                        href: '', download: '', rel: '',
                        click() { downloads.push({ name: this.download }); },
                        remove() {}
                    };
                }
                return {};
            },
            head: { appendChild() {} },
            body: { appendChild() {} }
        },
        fetch: async href => {
            const url = new URL(href);
            requests.push(url.pathname + url.search);
            const handler = routes[url.pathname + url.search] || routes[url.pathname];
            const response = handler ? (typeof handler === 'function' ? handler(url) : jsonResponse(handler)) : jsonResponse({ error: 'missing' }, 404);
            if (response && response.body) response.url = href;
            else {
                const wrapped = jsonResponse(response);
                wrapped.url = href;
                return wrapped;
            }
            return response;
        }
    };
    URL.createObjectURL = blob => { lastBlob = blob; return 'blob:answers'; };
    URL.revokeObjectURL = () => {};
    context.globalThis = context;
    vm.createContext(context);
    vm.runInContext(moduleSource + '\nthis.organizeCurrentBankAnswers = organizeCurrentBankAnswers; this.bankMatchKey = bankMatchKey; this.bankMergeRecords = bankMergeRecords; this.bankCorrectAnswer = bankCorrectAnswer;', context);
    return { context, requests, downloads, status, store, blob: () => lastBlob };
}

const ended = '2020-01-01T00:00:00.000Z';
function setRoutes(setId, examId, problems, statuses, submissions) {
    const routes = {
        ['/api/problem-sets/' + setId + '/exams']: {
            exam: { id: examId, userId: '77', problemSetId: setId, ended: true },
            problemSet: { id: setId, name: '题集' + setId, endAt: ended }
        },
        ['/api/problem-sets/' + setId + '/problem-summaries']: {
            summaries: { TRUE_OR_FALSE: { total: 1 }, MULTIPLE_CHOICE: { total: 2 } }
        },
        ['/api/problem-sets/' + setId + '/exam-problems?problem_type=TRUE_OR_FALSE']: {
            problemSetProblems: [problems.tf]
        },
        ['/api/problem-sets/' + setId + '/exam-problems?problem_type=MULTIPLE_CHOICE']: {
            problemSetProblems: problems.choice
        },
        ['/api/exams/' + examId + '/problem-sets/' + setId + '/problem-status']: { problemStatus: statuses.concat([{ id: '9999', problemSubmissionStatus: 'PROBLEM_ACCEPTED' }]) },
        ['/api/exams/' + examId + '/problem-sets/' + setId + '/submissions?limit=200']: submissions.list
    };
    Object.keys(submissions.details || {}).forEach(key => { routes[key] = submissions.details[key]; });
    return routes;
}

(async () => {
    const live = makeHarness({
        '/api/problem-sets/11/exams': {
            exam: { id: '901', userId: '77', problemSetId: '11', ended: false },
            problemSet: { id: '11', name: '进行中', endAt: '2099-01-01T00:00:00.000Z' }
        }
    }, '/problem-sets/11/exam');
    await live.context.organizeCurrentBankAnswers();
    assert.match(live.status.textContent, /尚未结束/);
    assert.equal(live.downloads.length, 0);
    assert.equal(live.requests.some(path => path.includes('last-submissions')), false);

    const first = makeHarness(setRoutes('11', '901', {
        tf: { id: '1001', problemId: '9001', type: 'TRUE_OR_FALSE', title: '判断', content: '地球是圆的。', problemConfig: { trueOrFalseProblemConfig: { choices: ['T', 'F'] } } },
        choice: [
            { id: '1002', problemId: '9002', type: 'MULTIPLE_CHOICE', title: '选择', content: '选出正确项', problemConfig: { multipleChoiceProblemConfig: { choices: ['甲', '乙'] } } },
            { id: '1003', problemId: '9003', type: 'MULTIPLE_CHOICE', title: '错选', content: '另一道选择题', problemConfig: { multipleChoiceProblemConfig: { choices: ['左', '右'] } } }
        ]
    }, [
        { id: '1001', problemSubmissionStatus: 'PROBLEM_WRONG_ANSWER' },
        { id: '1002', problemSubmissionStatus: 'PROBLEM_ACCEPTED' },
        { id: '1003', problemSubmissionStatus: 'PROBLEM_WRONG_ANSWER' }
    ], {
        list: { hasBefore: false, submissions: [] },
        details: {
            '/api/problem-sets/11/last-submissions?problemType=TRUE_OR_FALSE': {
                submission: { status: 'WRONG_ANSWER', submissionDetails: [{ problemSetProblemId: '1001', trueOrFalseSubmissionDetail: { answer: 'FALSE' } }] }
            },
            '/api/problem-sets/11/last-submissions?problemType=MULTIPLE_CHOICE': {
                submissionDetails: [
                    { problemSetProblemId: 1002, multipleChoiceSubmissionDetail: { answer: 1 } },
                    { problemSetProblemId: 1003, multipleChoiceSubmissionDetail: { answer: 0 } }
                ]
            }
        }
    }), '/problem-sets/11/exam/problems/type/1');
    await first.context.organizeCurrentBankAnswers();
    assert.equal(first.downloads.length, 1, first.status.textContent);
    assert.match(first.downloads[0].name, /^PNC-答案库-\d{8}-\d{4}\.json$/);
    assert.equal(first.requests.some(path => path.includes('standard-answers')), false);
    assert.equal(first.requests.some(path => path.includes('/api/exams/901/submissions/')), false);
    assert.equal(first.requests.some(path => path.includes('/api/submissions/')), false);
    assert.equal(first.requests.filter(path => path.includes('last-submissions')).length, 2);
    assert.equal(first.requests.some(path => path.includes('problemType=TRUE_OR_FALSE')), true);
    assert.equal(first.requests.some(path => path.includes('problemType=MULTIPLE_CHOICE')), true);
    assert.equal(first.requests.some(path => path.includes('problem_set_problem_id=') || path.includes('problemSetProblemId=')), false);
    assert.equal(first.requests.some(path => path.includes('valid-submissions')), false);
    assert.equal(first.requests.some(path => path.includes('MULTIPLE_CHOICE_MORE_THAN_ONE_ANSWER')), false);
    const exported = JSON.parse(await first.blob().text());
    const byStem = Object.fromEntries(exported.questions.map(row => [row.stem, row]));
    assert.deepEqual(byStem['地球是圆的。'].answer, ['T']);
    assert.equal(byStem['地球是圆的。'].answerSource, 'binary-verdict-inversion');
    assert.deepEqual(byStem['选出正确项'].answer, ['乙']);
    assert.equal(byStem['另一道选择题'].answer, null);
    assert.equal(byStem['另一道选择题'].id, undefined);

    const second = makeHarness(setRoutes('22', '902', {
        tf: { id: '2001', problemId: '8001', type: 'TRUE_OR_FALSE', title: '判断', content: '地球是圆的。', problemConfig: { trueOrFalseProblemConfig: { choices: ['T', 'F'] } } },
        choice: [
            { id: '2002', problemId: '8002', type: 'MULTIPLE_CHOICE', title: '选择', content: '选出正确项', problemConfig: { multipleChoiceProblemConfig: { choices: ['甲', '乙'] } } },
            { id: '2003', problemId: '8003', type: 'MULTIPLE_CHOICE', title: '错选', content: '另一道选择题', problemConfig: { multipleChoiceProblemConfig: { choices: ['左', '右'] } } }
        ]
    }, [
        { id: '2001', problemSubmissionStatus: 'PROBLEM_WRONG_ANSWER' },
        { id: '2002', problemSubmissionStatus: 'PROBLEM_WRONG_ANSWER' },
        { id: '2003', problemSubmissionStatus: 'PROBLEM_ACCEPTED' }
    ], {
        list: { hasBefore: false, submissions: [] },
        details: {
            '/api/problem-sets/22/last-submissions?problemType=TRUE_OR_FALSE': {
                submission: { submissionDetails: [{ problemSetProblemId: '2001', trueOrFalseSubmissionDetail: { answer: 'TRUE' } }] }
            },
            '/api/problem-sets/22/last-submissions?problemType=MULTIPLE_CHOICE': {
                submission: { submissionDetails: [{ problemSetProblemId: '2003', multipleChoiceSubmissionDetail: { answer: 'B' } }] }
            }
        }
    }), '/problem-sets/22/exam');
    second.store.set('pnc-question-bank-answers-v1', first.store.get('pnc-question-bank-answers-v1'));
    await second.context.organizeCurrentBankAnswers();
    const merged = JSON.parse(await second.blob().text());
    assert.equal(merged.questions.length, 3);
    const again = Object.fromEntries(merged.questions.map(row => [row.stem, row]));
    assert.deepEqual(again['选出正确项'].answer, ['乙']);
    assert.deepEqual(again['另一道选择题'].answer, ['右']);
    assert.equal(again['另一道选择题'].answerSource, 'accepted-submission');
    assert.equal(merged.filled, 1);
    assert.equal(second.requests.some(path => path.includes('/api/problem-sets/11/')), false);

    const denied = makeHarness(setRoutes('33', '903', {
        tf: { id: '3001', problemId: '7001', type: 'TRUE_OR_FALSE', title: '判断', content: '地球是圆的。', problemConfig: { trueOrFalseProblemConfig: { choices: ['T', 'F'] } } },
        choice: [
            { id: '3002', problemId: '7002', type: 'MULTIPLE_CHOICE', title: '选择', content: '选出正确项', problemConfig: { multipleChoiceProblemConfig: { choices: ['甲', '乙'] } } },
            { id: '3003', problemId: '7003', type: 'MULTIPLE_CHOICE', title: '错选', content: '另一道选择题', problemConfig: { multipleChoiceProblemConfig: { choices: ['左', '右'] } } }
        ]
    }, [
        { id: '3001', problemSubmissionStatus: 'PROBLEM_ACCEPTED' },
        { id: '3002', problemSubmissionStatus: 'PROBLEM_ACCEPTED' },
        { id: '3003', problemSubmissionStatus: 'PROBLEM_WRONG_ANSWER' }
    ], {
        list: {
            hasBefore: false,
            submissions: [
                { id: '701', problemType: 'TRUE_OR_FALSE', problemSetProblemId: '3001' },
                { id: '702', problemType: 'MULTIPLE_CHOICE', problemSetProblemId: '3002' }
            ]
        },
        details: {
            '/api/exams/903/submissions/701': jsonResponse({ error: 'denied' }, 403),
            '/api/submissions/701': jsonResponse({ error: 'denied' }, 403),
            '/api/exams/903/submissions/702': jsonResponse({ error: 'denied' }, 403),
            '/api/submissions/702': jsonResponse({ error: 'denied' }, 403),
            '/api/problem-sets/33/last-submissions?problemType=TRUE_OR_FALSE': {},
            '/api/exams/903/problem-sets/33/last-submissions?problemType=TRUE_OR_FALSE': {},
            '/api/problem-sets/33/last-submissions?problemType=MULTIPLE_CHOICE': {},
            '/api/exams/903/problem-sets/33/last-submissions?problemType=MULTIPLE_CHOICE': {},
            '/api/exams/903/valid-submissions?problemSetId=33': {
                submissions: [
                    { problemType: 'TRUE_OR_FALSE', submissionDetails: [{ problemSetProblemId: '3001', trueOrFalseSubmissionDetail: { answer: 'TRUE' } }] },
                    { problemType: 'MULTIPLE_CHOICE', submissionDetails: [{ problemSetProblemId: '3002', multipleChoiceSubmissionDetail: { answer: 1 } }] }
                ]
            }
        }
    }), '/problem-sets/33/exam');
    await denied.context.organizeCurrentBankAnswers();
    assert.equal(denied.downloads.length, 1, denied.status.textContent);
    assert.doesNotMatch(denied.status.textContent, /无法访问/);
    assert.equal(denied.requests.some(path => path.includes('/api/exams/903/submissions/') || path.includes('/api/submissions/')), false);
    assert.equal(denied.requests.some(path => path.includes('/api/exams/903/valid-submissions?problemSetId=33')), true);
    const recovered = JSON.parse(await denied.blob().text());
    const recoveredByStem = Object.fromEntries(recovered.questions.map(row => [row.stem, row]));
    assert.deepEqual(recoveredByStem['地球是圆的。'].answer, ['T']);
    assert.deepEqual(recoveredByStem['选出正确项'].answer, ['乙']);

    const longId = '2130828370781822979';
    const raw = makeHarness({
        '/api/problem-sets/44/exams': {
            exam: { id: '904', userId: '77', problemSetId: '44', ended: true },
            problemSet: { id: '44', name: '长题号', endAt: ended }
        },
        '/api/problem-sets/44/problem-summaries': { summaries: { PROGRAMMING: { total: 1 } } },
        '/api/problem-sets/44/exam-problems?problem_type=PROGRAMMING': {
            problemSetProblems: [{ id: longId, problemId: '9009', type: 'PROGRAMMING', title: '编程', content: '编写程序' }]
        },
        '/api/exams/904/problem-sets/44/problem-status': { problemStatus: [{ id: longId, problemSubmissionStatus: 'PROBLEM_ACCEPTED' }] },
        ['/api/problem-sets/44/last-submissions?problem_set_problem_id=' + longId]: {
            raw: '{"submission":{"problemSetProblemId":' + longId + ',"submissionDetails":[{"problemSetProblemId":' + longId + ',"programmingSubmissionDetail":{"program":"int main(){}"}}]}}'
        }
    }, '/problem-sets/44/exam');
    await raw.context.organizeCurrentBankAnswers();
    assert.equal(raw.downloads.length, 1, raw.status.textContent);
    const rawExport = JSON.parse(await raw.blob().text());
    assert.equal(rawExport.questions[0].answer, 'int main(){}');

    console.log('PASS ended-set answers merge by stem and keep wrong choices unknown');
})().catch(error => {
    console.error(error);
    process.exit(1);
});
