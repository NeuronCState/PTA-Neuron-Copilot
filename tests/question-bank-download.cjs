const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');

const official = fs.readFileSync('PNC.user.js', 'utf8');
const beta = fs.readFileSync('PNC-2.2.0-beta.1.user.js', 'utf8');

assert.match(official, /^\/\/ @version\s+2\.2\.0$/m);
assert.doesNotMatch(official, /pta-bank-scan|pnc-question-bank-v1|下载当前题集/);
assert.match(beta, /^\/\/ @version\s+2\.2\.0-beta\.15$/m);
assert.match(beta, /concurrency: 1/);
assert.doesNotMatch(beta, /concurrency: 4/);
assert.match(beta, /var RELEASE_FEATURES = \{ review: false, developer: true \}/);
assert.match(official, /var RELEASE_FEATURES = \{ review: false, developer: false \}/);
assert.match(beta, /id="pta-bank-scan"/);
assert.match(beta, /下载当前题集/);
assert.match(beta, /bindQuestionBankBeta\(\)/);
const start = beta.indexOf('    // BEGIN question bank download beta');
const end = beta.indexOf('    // END question bank download beta');
assert.ok(start >= 0 && end > start, 'beta bank module markers missing');
const moduleSource = beta.slice(start, end);
assert.doesNotMatch(moduleSource, /standard-answers|listBankProblemSets|\/api\/problem-sets\?filter/);

function jsonResponse(data, status = 200) {
    const body = Buffer.from(JSON.stringify(data));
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

function makeHarness(routes, pathname = '/problem-sets/11/exam/problems/type/2') {
    const requests = [];
    const downloads = [];
    let lastBlob = null;
    const status = { textContent: '请先进入一个题集' };
    const scan = { disabled: true, addEventListener() {} };
    const stop = { hidden: true, addEventListener() {} };
    const elements = {
        'pta-bank-status': status,
        'pta-bank-scan': scan,
        'pta-bank-stop': stop,
        'pta-bank-style': null
    };
    const context = {
        console,
        URL,
        AbortController,
        Date,
        JSON,
        Math,
        String,
        Number,
        Array,
        Object,
        Buffer,
        Uint8Array,
        TextDecoder,
        Blob,
        setTimeout,
        clearTimeout,
        toast() {},
        log() {},
        location: { origin: 'https://pintia.cn', pathname },
        document: {
            getElementById: id => elements[id] || null,
            createElement(tag) {
                if (tag === 'style') return { id: '', textContent: '' };
                if (tag === 'a') {
                    return {
                        href: '', download: '', rel: '',
                        click() { downloads.push({ href: this.href, name: this.download }); },
                        remove() {}
                    };
                }
                return {};
            },
            head: { appendChild() {} },
            body: { appendChild() {} }
        },
        fetch: async (href) => {
            const url = new URL(href);
            requests.push(url.pathname + url.search);
            const key = url.pathname + url.search;
            const handler = routes[key] || routes[url.pathname];
            if (!handler) {
                const missing = jsonResponse({ error: 'missing' }, 404);
                missing.url = href;
                return missing;
            }
            const result = typeof handler === 'function' ? handler(url) : handler;
            const response = result && result.body ? result : jsonResponse(result);
            response.url = href;
            return response;
        }
    };
    URL.createObjectURL = blob => { lastBlob = blob; return 'blob:bank'; };
    URL.revokeObjectURL = () => {};
    context.globalThis = context;
    vm.createContext(context);
    vm.runInContext(moduleSource + '\nthis.scanAndDownloadQuestionBank = scanAndDownloadQuestionBank; this.bankSimpleQuestion = bankSimpleQuestion; this.bankAllowedPath = bankAllowedPath; this.syncQuestionBankBeta = syncQuestionBankBeta; this.currentBankSetId = currentBankSetId;', context);
    return { context, requests, downloads, status, scan, stop, blob: () => lastBlob };
}

assert.equal(makeHarness({}).context.bankAllowedPath(new URL('https://pintia.cn/api/problem-sets/11/exam-problems?problem_type=MULTIPLE_CHOICE')), true);
assert.equal(makeHarness({}).context.bankAllowedPath(new URL('https://pintia.cn/api/problem-sets?filter=%7B%7D&page=0&limit=30')), false);
assert.equal(makeHarness({}).context.bankAllowedPath(new URL('https://pintia.cn/api/problem-sets/12/standard-answers?problem_type=MULTIPLE_CHOICE')), false);

const simple = makeHarness({}).context.bankSimpleQuestion({
    id: '1001',
    problemId: '9001',
    type: 'MULTIPLE_CHOICE',
    title: '看图题',
    content: '输出结果是（）。@[](1)\n\n![demo.png](~/468fa384-2ad6-4fb8-9fec-f285e9b6dce3.png)\n```\nint a=1;\n```\nA. 1\nB. 2\n',
    problemConfig: { multipleChoiceProblemConfig: { choices: ['1', '2'] } },
    answer: 'A'
}, 'MULTIPLE_CHOICE', '11');
assert.equal(simple.stem, '输出结果是（）。');
assert.deepEqual(Array.from(simple.choices), ['1', '2']);
assert.deepEqual(Array.from(simple.code), ['int a=1;']);
assert.deepEqual(Array.from(simple.images), ['https://pintia.cn/problem-sets/11/problems/9001/files/468fa384-2ad6-4fb8-9fec-f285e9b6dce3.png']);
assert.equal(simple.answer, undefined);
assert.equal(simple.content, undefined);

(async () => {
    const offSet = makeHarness({}, '/');
    offSet.context.syncQuestionBankBeta(true);
    assert.equal(offSet.scan.disabled, true);
    assert.equal(offSet.status.textContent, '请先进入一个题集');
    await offSet.context.scanAndDownloadQuestionBank();
    assert.equal(offSet.downloads.length, 0);

    const routes = {
        '/api/problem-sets/11/exams': { exam: { id: '901', userId: '77', problemSetId: '11' }, problemSet: { id: '11', name: '当前题集' } },
        '/api/problem-sets/11/problem-summaries': {
            summaries: {
                MULTIPLE_CHOICE: { total: 1 },
                PROGRAMMING: { total: 1 },
                MULTIPLE_CHOICE_MORE_THAN_ONE_ANSWER: { total: 0 },
                SUBJECTIVE: { total: 2 }
            }
        },
        '/api/problem-sets/11/exam-problems?problem_type=MULTIPLE_CHOICE': {
            problemSetProblems: [{
                id: '1001', problemId: '9001', type: 'MULTIPLE_CHOICE', title: '选择',
                content: '题干@[](1)\nA. 甲\nB. 乙\n',
                problemConfig: { multipleChoiceProblemConfig: { choices: ['甲', '乙'] } },
                answer: 'A'
            }]
        },
        '/api/problem-sets/11/exam-problems?problem_type=PROGRAMMING': {
            problemSetProblems: [{
                id: '1002', problemId: '9002', type: 'PROGRAMMING', title: '编程',
                content: '编写程序\n```in\n1\n```\n',
                problemConfig: { programmingProblemConfig: { exampleTestDatas: [{ input: '1', output: '2' }] } }
            }]
        }
    };
    const harness = makeHarness(routes);
    harness.context.syncQuestionBankBeta(true);
    assert.equal(harness.scan.disabled, false);
    await harness.context.scanAndDownloadQuestionBank();
    assert.equal(harness.downloads.length, 1);
    assert.match(harness.downloads[0].name, /^PNC-题集-11-\d{8}-\d{4}\.json$/);
    assert.equal(harness.requests.some(path => path.includes('/api/problem-sets?')), false);
    assert.equal(harness.requests.some(path => path.includes('/api/problem-sets/22/')), false);
    assert.equal(harness.requests.some(path => path.includes('standard-answers')), false);
    assert.equal(harness.requests.some(path => path.includes('exam-submissions')), false);
    assert.equal(harness.requests.some(path => path.includes('last-submissions') || path.includes('problem-status')), false);
    assert.equal(harness.requests.some(path => path.includes('MULTIPLE_CHOICE_MORE_THAN_ONE_ANSWER')), false);
    const exported = JSON.parse(await harness.blob().text());
    assert.deepEqual(Object.keys(exported), ['problemSetId', 'name', 'questions']);
    assert.equal(exported.problemSetId, '11');
    assert.equal(exported.name, '当前题集');
    assert.equal(exported.questions.length, 2);
    assert.equal(exported.questions[0].stem, '题干');
    assert.deepEqual(Array.from(exported.questions[0].choices), ['甲', '乙']);
    assert.deepEqual(Array.from(exported.questions[1].code), ['1']);
    assert.equal(exported.questions[0].answer, undefined);
    assert.match(harness.status.textContent, /已下载当前题集 2 道题/);

    console.log('PASS current-set download writes simple JSON and stays off outside a problem set');
})().catch(error => {
    console.error(error);
    process.exit(1);
});
