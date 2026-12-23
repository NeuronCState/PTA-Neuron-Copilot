const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');

const official = fs.readFileSync('PNC.user.js', 'utf8');
const beta = fs.readFileSync('PNC-2.2.0-beta.1.user.js', 'utf8');

assert.match(official, /^\/\/ @version\s+2\.2\.0$/m);
assert.doesNotMatch(official, /pta-bank-scan|pnc-question-bank-v1/);
assert.match(beta, /^\/\/ @version\s+2\.2\.0-beta\.1$/m);
assert.match(beta, /@updateURL\s+https:\/\/raw\.githubusercontent\.com\/NeuronCState\/PTA-Neuron-Copilot\/cursor\/question-bank-download-beta-0068\/PNC-2\.2\.0-beta\.1\.user\.js/);
assert.match(beta, /id="pta-bank-scan"/);
assert.match(beta, /bindQuestionBankBeta\(\)/);
assert.doesNotMatch(beta, /standard-answers/);

const start = beta.indexOf('    // BEGIN question bank download beta');
const end = beta.indexOf('    // END question bank download beta');
assert.ok(start >= 0 && end > start, 'beta bank module markers missing');
const moduleSource = beta.slice(start, end);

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

function makeHarness(routes) {
    const requests = [];
    const downloads = [];
    let lastBlob = null;
    const status = { textContent: '尚未扫描' };
    const scan = { disabled: false, addEventListener() {} };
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
        confirm: () => true,
        toast() {},
        log() {},
        location: { origin: 'https://pintia.cn' },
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
        URL,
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
    vm.runInContext(moduleSource + '\nthis.scanAndDownloadQuestionBank = scanAndDownloadQuestionBank; this.bankQuestionRecord = bankQuestionRecord; this.bankAllowedPath = bankAllowedPath; this.bankCollection = bankCollection;', context);
    return { context, requests, downloads, status, scan, stop, blob: () => lastBlob };
}

assert.equal(makeHarness({}).context.bankAllowedPath(new URL('https://pintia.cn/api/problem-sets?filter=%7B%7D&page=0&limit=30')), true);
assert.equal(makeHarness({}).context.bankAllowedPath(new URL('https://pintia.cn/api/problem-sets/12/standard-answers?problem_type=MULTIPLE_CHOICE')), false);
assert.equal(makeHarness({}).context.bankAllowedPath(new URL('https://evil.example/api/problem-sets')), false);

const choice = makeHarness({}).context.bankQuestionRecord({
    id: '101',
    type: 'MULTIPLE_CHOICE',
    title: '示例选择',
    content: '1+1=?',
    problemConfig: { multipleChoiceProblemConfig: { choices: [{ label: 'A', content: '1' }, { label: 'B', content: '2' }] } },
    answer: 'B',
    standardAnswer: 'B'
}, 'MULTIPLE_CHOICE');
assert.deepEqual(choice.choices.map(item => item.label), ['A', 'B']);
assert.equal(choice.answer, undefined);
assert.equal(choice.standardAnswer, undefined);

assert.throws(() => makeHarness({}).context.bankQuestionRecord({
    id: '102', type: 'MULTIPLE_CHOICE', title: '缺选项', content: '题干', problemConfig: {}
}, 'MULTIPLE_CHOICE'), /missing-options/);

(async () => {
    const routes = {
        '/api/problem-sets?filter=%7B%7D&page=0&limit=30': {
            total: 2,
            problemSets: [
                { id: '11', name: '可读题集' },
                { id: '22', name: '无权限题集' }
            ]
        },
        '/api/problem-sets/11/exams': { exam: { id: '901', userId: '77', problemSetId: '11' }, problemSet: { id: '11' } },
        '/api/problem-sets/11/problem-summaries': {
            summaries: {
                MULTIPLE_CHOICE: { total: 1 },
                PROGRAMMING: { total: 1 },
                SUBJECTIVE: { total: 2 }
            }
        },
        '/api/problem-sets/11/exam-problems?problem_type=MULTIPLE_CHOICE': {
            problemSetProblems: [{
                id: '1001', type: 'MULTIPLE_CHOICE', title: '选择', content: '题干',
                problemConfig: { multipleChoiceProblemConfig: { choices: ['甲', '乙'] } },
                answer: 'A'
            }]
        },
        '/api/problem-sets/11/exam-problems?problem_type=PROGRAMMING': {
            problemSetProblems: [{
                id: '1002', type: 'PROGRAMMING', title: '编程', content: '编写程序',
                problemConfig: { programmingProblemConfig: { exampleTestDatas: [{ input: '1', output: '2' }] } }
            }]
        },
        '/api/problem-sets/22/exams': jsonResponse({ error: 'denied' }, 403)
    };
    const harness = makeHarness(routes);
    await harness.context.scanAndDownloadQuestionBank();
    assert.equal(harness.downloads.length, 1);
    assert.match(harness.downloads[0].name, /^PNC-题库-\d{8}-\d{4}\.json$/);
    assert.equal(harness.requests.some(path => path.includes('standard-answers')), false);
    assert.equal(harness.requests.some(path => path.includes('exam-submissions')), false);
    assert.match(harness.status.textContent, /已下载 1 个题集、2 道格式题/);
    assert.match(harness.status.textContent, /跳过 1 个题集/);
    const exported = JSON.parse(await harness.blob().text());
    assert.equal(exported.format, 'pnc-question-bank-v1');
    assert.equal(exported.questionCount, 2);
    assert.equal(exported.sets[0].questions[0].answer, undefined);
    assert.equal(exported.sets[0].skippedTypes[0].type, 'SUBJECTIVE');
    assert.equal(exported.skipped[0].id, '22');

    const login = makeHarness({
        '/api/problem-sets?filter=%7B%7D&page=0&limit=30': jsonResponse({ error: 'login' }, 401)
    });
    await login.context.scanAndDownloadQuestionBank();
    assert.equal(login.downloads.length, 0);
    assert.equal(login.status.textContent, '请先登录拼题 A');

    console.log('PASS beta bank scan downloads formatted questions, skips unreadable sets, and never requests answers');
})().catch(error => {
    console.error(error);
    process.exit(1);
});
