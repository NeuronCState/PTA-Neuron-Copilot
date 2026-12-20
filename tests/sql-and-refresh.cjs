const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');

const src = fs.readFileSync('PNC.user.js', 'utf8');
const section = (a, b) => {
    const start = src.indexOf(a);
    assert.ok(start >= 0, `Missing start marker: ${a}`);
    const end = src.indexOf(b, start);
    assert.ok(end > start, `Missing end marker: ${b}`);
    return src.slice(start, end);
};

// 1. Metadata, constants, and UI option checks
assert.match(src, /^\/\/ @version\s+2\.2\.0$/m, 'PNC.user.js version should be 2.2.0');
assert.match(src, /<option value="sql">SQL<\/option>/, 'UI language select must include SQL option');
assert.match(src, /sql:\s*'SQL'/, 'LANG_NAMES must include sql');
assert.match(src, /'10':\s*'sql_programming'/, 'QUESTION_TYPES must include 10 -> sql_programming');
assert.match(src, /\['auto',\s*'c',\s*'cpp',\s*'python',\s*'java',\s*'pascal',\s*'sql'\]/, 'loadState must allow sql');

const v220 = fs.readFileSync('PTA Neuron Copilot-2.2.0.user.js', 'utf8');
assert.match(v220, /^\/\/ @version\s+2\.2\.0$/m, '2.2.0 script version must be 2.2.0');
assert.match(v220, /@updateURL\s+https:\/\/raw\.githubusercontent\.com\/NeuronCState\/PTA-Neuron-Copilot\/main\/PTA%20Neuron%20Copilot-2\.2\.0\.user\.js/);
assert.match(v220, /@downloadURL\s+https:\/\/raw\.githubusercontent\.com\/NeuronCState\/PTA-Neuron-Copilot\/main\/PTA%20Neuron%20Copilot-2\.2\.0\.user\.js/);

// 2. typeRoute, nextTypeLink, savedQuestionProgress for type/10
{
    const base = 'https://pintia.cn/problem-sets/2107758640013041664/exam/problems/type/';
    const location = { href: base + '10', pathname: '/problem-sets/2107758640013041664/exam/problems/type/10' };
    const link = (id, text, href = base + id) => ({ href, text, getAttribute: n => n === 'href' ? href : null });
    const links = [
        link(7, '编程题 2 / 2'),
        link(10, 'SQL编程题 0 / 55')
    ];
    const ctx = {
        URL,
        location,
        QUESTION_TYPES: { '1': 'judge', '2': 'choice', '3': 'multi_choice', '4': 'fill', '5': 'program_fill', '6': 'function', '7': 'programming', '10': 'sql_programming' },
        queryAll: s => (s === 'a[href]' || s === 'a') ? links : [],
        textOf: n => n.text || ''
    };
    const nav = vm.runInNewContext(
        section('    function typeRoute(', '    function typePageFingerprint(') +
        section('    function savedQuestionProgress(', '    function setQuestionProgress(') +
        '({typeRoute, nextTypeLink, savedQuestionProgress})',
        ctx
    );
    const route = nav.typeRoute(base + '10');
    assert.ok(route, 'typeRoute should match /type/10');
    assert.equal(route.id, '10');
    assert.equal(route.set, '2107758640013041664');

    location.href = base + '7';
    const next = nav.nextTypeLink({});
    assert.ok(next, 'nextTypeLink should navigate from type/7 to type/10');
    assert.equal(next.route.id, '10');

    location.href = base + '10';
    const progress = nav.savedQuestionProgress();
    assert.equal(progress.current, 0);
    assert.equal(progress.total, 55);
}

// 3. detectType, detectLanguage, compilerLanguage, requiredCompilerLanguage
{
    const base = 'https://pintia.cn/problem-sets/2107758640013041664/exam/problems/type/10';
    const ctx = {
        location: { href: base, pathname: '/problem-sets/2107758640013041664/exam/problems/type/10' },
        document: {
            title: '数据库原理-第3章 连接查询',
            body: { textContent: 'SQL编程题 55' },
            getElementById: id => id === 'tab-SQL_PROGRAMMING' ? { classList: { contains: c => c === 'active' } } : null
        },
        QUESTION_TYPES: { '1': 'judge', '2': 'choice', '3': 'multi_choice', '4': 'fill', '5': 'program_fill', '6': 'function', '7': 'programming', '10': 'sql_programming' },
        LANG_NAMES: { c: 'C', cpp: 'C++', python: 'Python', java: 'Java', pascal: 'Pascal', sql: 'SQL' },
        state: { language: 'auto' },
        textOf: n => n && (n.text || n.textContent) || '',
        queryAll: s => s.startsWith('a[href') ? [{ text: '数据库原理-第3章 连接查询' }] : (s === '.cm-editor' ? [{}] : [])
    };
    const langApi = vm.runInNewContext(
        section('    function detectType(', '    function extractOptions(') +
        section('    function compilerLanguage(', '    function compilerScope(') +
        '({detectType, detectLanguage, compilerLanguage, requiredCompilerLanguage})',
        ctx
    );
    assert.equal(langApi.detectType(), 'sql_programming');
    assert.equal(langApi.detectLanguage(''), 'sql');
    assert.equal(langApi.detectLanguage('SELECT maker FROM Product WHERE type = \'PC\';'), 'sql');
    assert.equal(langApi.compilerLanguage('SQL (SQL)'), 'sql');
    assert.equal(langApi.compilerLanguage('MySQL'), 'sql');
    assert.equal(langApi.compilerLanguage('PostgreSQL'), 'sql');
    assert.equal(langApi.compilerLanguage('SQLite'), 'sql');
    assert.equal(langApi.compilerLanguage('JavaScript'), '');
    assert.equal(langApi.requiredCompilerLanguage({}), 'sql');

    // DOM fallback without /type/10 URL and without .cm-editor (list page)
    ctx.location.pathname = '/problem-sets/2107758640013041664/exam/problems';
    ctx.queryAll = s => s.startsWith('a[href') ? [{ text: '数据库原理-第3章 连接查询' }] : [];
    assert.equal(langApi.detectType(), 'sql_programming');
    assert.equal(langApi.requiredCompilerLanguage({}), 'sql');

    // Active tab fallbacks for programming and function list pages
    ctx.document.getElementById = id => id === 'tab-PROGRAMMING' ? { classList: { contains: c => c === 'active' } } : null;
    assert.equal(langApi.detectType(), 'programming');
    ctx.document.getElementById = id => id === 'tab-CODE_COMPLETION' ? { classList: { contains: c => c === 'active' } } : null;
    assert.equal(langApi.detectType(), 'function');

    // Active type link fallback
    ctx.document.getElementById = () => null;
    ctx.document.querySelector = s => s.includes('a.active') ? { href: 'https://pintia.cn/problem-sets/1/exam/problems/type/6' } : null;
    assert.equal(langApi.detectType(), 'function');
    ctx.document.querySelector = () => null;

    // Course title fallback without SQL tab
    ctx.location.href = 'https://pintia.cn/problem-sets/1/exam/problems';
    assert.equal(langApi.detectLanguage(''), 'sql');
}

// 4. promptFor('sql_programming', ...) includes SQL rule and problemInfo
{
    const ctx = {
        state: { language: 'sql' },
        LANG_NAMES: { c: 'C', cpp: 'C++', python: 'Python', java: 'Java', pascal: 'Pascal', sql: 'SQL' },
        detectLanguage: () => 'sql',
        resolveLanguage: (code, pref) => pref || 'sql',
        languageLabel: () => 'SQL'
    };
    const promptFor = vm.runInNewContext(section('    function promptFor(', '    function baseUrl(') + 'promptFor', ctx);
    const out = promptFor('sql_programming', {
        description: '查询速度至少为160MHz的PC的制造商。',
        problemInfo: '数据库: MySQL\n结果输出要求: 严格对比顺序与数据',
        language: 'sql'
    }, 2);
    assert.match(out, /【编程语言】SQL/);
    assert.match(out, /【题目环境与评测要求】\n数据库: MySQL\n结果输出要求: 严格对比顺序与数据/);
    assert.match(out, /只输出完整、可直接执行的 SQL 语句，不要 markdown 代码块、解释或注释。/);
}

// 5. Auto-refresh button discovery and 2s polling in waitForSubmissionScore
(async () => {
    let clock = 0;
    let refreshClicks = 0;
    let closeClicks = 0;
    let outsideClicks = 0;
    const refreshBtn = {
        disabled: false,
        text: '刷新',
        getAttribute: () => null,
        getClientRects: () => [{}],
        click() { refreshClicks++; }
    };
    const confirmBtn = {
        disabled: false,
        text: '确认',
        getAttribute: () => null,
        getClientRects: () => [{}],
        click() { closeClicks++; }
    };
    const outsideRefreshBtn = {
        disabled: false,
        text: '刷新',
        getAttribute: () => null,
        getClientRects: () => [{}],
        click() { outsideClicks++; }
    };
    const modal = { buttons: [refreshBtn, confirmBtn] };
    const sequence = [
        '提交结果 评测中',
        '提交结果 评测中',
        '提交结果 评测中',
        '提交结果 评测中', // t = 1500ms
        '提交结果 评测中', // t = 2000ms -> click #1
        '提交结果 评测中',
        '提交结果 评测中',
        '提交结果 评测中',
        '提交结果 评测中', // t = 4000ms -> click #2
        '提交结果 答案正确 分数 3 / 3' // t = 4500ms -> done, no extra click
    ];
    let idx = 0;
    const parser = vm.runInNewContext(section('    function parseSubmissionScore(', '    function readSubmissionScore(') + 'parseSubmissionScore');
    const context = {
        state: { running: true },
        Date: { now: () => clock },
        sleep: async ms => { clock += ms; },
        textOf: n => n.text || '',
        cleanText: s => String(s || '').trim(),
        queryAll: (sel, root) => root === modal ? modal.buttons : [outsideRefreshBtn],
        submissionResultContainer: () => modal,
        submissionSnapshot: () => sequence[Math.min(idx++, sequence.length - 1)],
        parseSubmissionScore: parser
    };
    const api = vm.runInNewContext(
        section('    function refreshSubmissionResultButton(', '    async function waitForSubmitButton(') +
        section('    async function waitForSubmissionScore(', '    function concurrentJob(') +
        '({refreshSubmissionResultButton, waitForSubmissionScore})',
        context
    );
    assert.equal(api.refreshSubmissionResultButton(modal), refreshBtn);
    assert.equal(api.refreshSubmissionResultButton(null), null);

    const score = await api.waitForSubmissionScore(10000, '');
    assert.equal(score.score, 3);
    assert.equal(score.total, 3);
    assert.equal(refreshClicks, 2, 'Should click modal refresh button every 2s while pending');
    assert.equal(closeClicks, 0, 'Must not click confirm/close button while pending');
    assert.equal(outsideClicks, 0, 'Must never click refresh button outside the result modal');

    // Icon-only aria-label refresh button support
    const iconRefresh = {
        disabled: false,
        text: '',
        getAttribute: k => k === 'aria-label' ? '刷新评测结果' : null,
        getClientRects: () => [{}]
    };
    modal.buttons = [confirmBtn, iconRefresh];
    assert.equal(api.refreshSubmissionResultButton(modal), iconRefresh);

    // 6. enterCodeProblemFromList always clicks the first row link and waits for both statement and editor
    let hasMarkdown = false;
    let hasEditor = false;
    let pollCount = 0;
    let clickedLink = '';
    const firstRow = { id: 'r1', link: { text: '第一题', click() { clickedLink = this.text; hasMarkdown = true; } } };
    const secondRow = { id: 'r2', link: { text: '第二题', click() { clickedLink = this.text; } } };
    const listCtx = {
        state: { running: true, runId: 42 },
        Date: { now: () => clock },
        sleep: async ms => {
            clock += ms;
            if (hasMarkdown && !hasEditor) {
                pollCount++;
                if (pollCount >= 2) hasEditor = true;
            }
        },
        editableEditor: () => hasEditor ? {} : null,
        textOf: n => n && n.text || '',
        log() {},
        queryAll: (sel, root) => {
            if (sel === '.rendered-markdown') return hasMarkdown ? [{}] : [];
            if (sel === 'table[class*="DataTable"] tbody tr') return [firstRow, secondRow];
            if (sel === 'td div[id] a') return root ? [root.link] : [];
            return [];
        }
    };
    const enterFn = vm.runInNewContext(
        section('    async function enterCodeProblemFromList(', '    async function autoSolve(') +
        'enterCodeProblemFromList',
        listCtx
    );
    const ok = await enterFn(42);
    assert.equal(ok, true);
    assert.equal(clickedLink, '第一题', 'Must always enter the first problem in the list');
    assert.equal(hasEditor, true, 'Must wait until editable editor is also ready');
    assert.ok(pollCount >= 2, 'Must not resolve while only .rendered-markdown is mounted');

    // 7. readSubmissionSummaryFromDOM reads directly from 状态 / 分数 DOM grid cells
    {
        const cell = (label, value) => ({ children: [{ text: label }, { text: value }] });
        const makeModal = (cells, fullText) => ({ cells, text: fullText });
        let curModal = null;
        let clockDom = 0;
        const domCtx = {
            state: { running: true },
            Date: { now: () => clockDom },
            sleep: async ms => { clockDom += ms; },
            textOf: n => n && n.text || '',
            queryAll: (sel, root) => sel.includes('space-y-1') ? (root && root.cells || []) : [],
            submissionResultContainer: () => curModal,
            submissionSnapshot: () => curModal ? curModal.text : '',
            parseSubmissionScore: parser
        };
        const domApi = vm.runInNewContext(
            section('    function readSubmissionSummaryFromDOM(', '    function closeSubmissionResult(') +
            section('    async function waitForSubmissionScore(', '    function concurrentJob(') +
            '({readSubmissionSummaryFromDOM, readSubmissionScore, waitForSubmissionScore})',
            domCtx
        );

        // Exact 状态.html structure
        curModal = makeModal(
            [cell('题目', 'R1-5'), cell('状态', '运行时错误'), cell('分数', '0 / 3')],
            '提交结果 题目 R1-5 状态 运行时错误 分数 0 / 3 评测详情 测试点 0 运行时错误 0 提交代码 SELECT e.LastName FROM Employee e'
        );
        const rtDom = domApi.readSubmissionSummaryFromDOM(curModal);
        assert.equal(rtDom.status, '运行时错误');
        assert.equal(rtDom.score, 0);
        assert.equal(rtDom.total, 3);
        assert.ok(!rtDom.feedback.includes('SELECT e.LastName'));

        // Unlisted/custom future status with NO "错误"/"失败"/"Error" keyword at all
        curModal = makeModal(
            [cell('状态', '权限校验未通过'), cell('分数', '0 / 3')],
            '提交结果 状态 权限校验未通过 分数 0 / 3 评测详情 SQL 执行受限'
        );
        const customDom = domApi.readSubmissionScore();
        assert.equal(customDom.status, '权限校验未通过');
        assert.equal(customDom.score, 0);
        assert.equal(customDom.total, 3);
        assert.match(customDom.feedback, /SQL 执行受限/);

        // Pending DOM states must return { pending: true } and readSubmissionScore() must return null
        for (const pendingStatus of ['等待评测', '正在评测', 'Processing', '-', '']) {
            curModal = makeModal(
                [cell('状态', pendingStatus), cell('分数', '0 / 3')],
                '提交结果 状态 ' + pendingStatus + ' 分数 0 / 3'
            );
            assert.deepEqual(
                { pending: domApi.readSubmissionSummaryFromDOM(curModal).pending },
                { pending: true },
                `Expected pending for DOM status: ${pendingStatus}`
            );
            assert.equal(domApi.readSubmissionScore(), null);
        }

        // waitForSubmissionScore transitions from DOM pending -> custom terminal status
        const seq = [
            makeModal([cell('状态', '正在评测'), cell('分数', '0 / 3')], '提交结果 状态 正在评测 分数 0 / 3'),
            makeModal([cell('状态', '权限校验未通过'), cell('分数', '0 / 3')], '提交结果 状态 权限校验未通过 分数 0 / 3')
        ];
        let si = 0;
        domCtx.submissionResultContainer = () => { curModal = seq[Math.min(si++, seq.length - 1)]; return curModal; };
        const waited = await domApi.waitForSubmissionScore(5000, '');
        assert.equal(waited.status, '权限校验未通过');
        assert.equal(waited.score, 0);
        assert.equal(waited.total, 3);
    }

    // 7b. Fallback parseSubmissionScore covers PTA real statuses & pending guards
    const statusHtmlText = '提交结果 题目 R1-5 用户 测试 编译器 - 内存 0 / - KB 用时 0 / 400 ms 状态 运行时错误 分数 0 / 3 评测时间 2026/12/20 15:14:24 评测详情 测试点 提示 用时(ms) 结果 得分 0 0 运行时错误 0 1 0 运行时错误 0 提交代码 SELECT e.LastName FROM Employee e';
    const rt = parser(statusHtmlText);
    assert.ok(rt, 'Must parse 运行时错误 from 状态.html');
    assert.equal(rt.score, 0);
    assert.equal(rt.total, 3);
    assert.equal(rt.status, '运行时错误');
    assert.ok(!rt.feedback.includes('SELECT e.LastName'), 'Feedback should exclude submitted source code');

    for (const [label, text, expectedScore, expectedTotal, expectedStatus] of [
        ['编译错误 0/3', '提交结果 状态 编译错误 分数 0 / 3 syntax error', 0, 3, '编译错误'],
        ['编译错误 -/3', '提交结果 状态 编译错误 分数 - / 3 near SELECT', 0, 3, '编译错误'],
        ['非零返回', '提交结果 状态 非零返回 分数 0 / 10', 0, 10, '非零返回'],
        ['段错误', '提交结果 状态 段错误 分数 0 / 10', 0, 10, '段错误'],
        ['浮点错误', '提交结果 状态 浮点错误 分数 0 / 10', 0, 10, '浮点错误'],
        ['运行超时', '提交结果 状态 运行超时 分数 0 / 10', 0, 10, '运行超时'],
        ['内存超限', '提交结果 状态 内存超限 分数 0 / 10', 0, 10, '内存超限'],
        ['输出超限', '提交结果 状态 输出超限 分数 0 / 10', 0, 10, '输出超限'],
        ['格式错误', '提交结果 状态 格式错误 分数 0 / 10', 0, 10, '格式错误'],
        ['语法错误', '提交结果 状态 语法错误 分数 0 / 3', 0, 3, '错误'],
        ['内部错误', '提交结果 状态 内部错误 分数 - / 3', 0, 3, '内部错误'],
        ['Runtime Error', '提交结果 Status Runtime Error Score 分数 0 / 3', 0, 3, 'Runtime Error'],
        ['Compile Error', '提交结果 Status Compile Error 分数 - / 3', 0, 3, 'Compile Error'],
        ['Time Limit Exceeded', '提交结果 Status Time Limit Exceeded 分数 0 / 10', 0, 10, 'Time Limit Exceeded']
    ]) {
        const parsed = parser(text);
        assert.ok(parsed, `Expected verdict to parse: ${label}`);
        assert.equal(parsed.score, expectedScore, `${label} score`);
        assert.equal(parsed.total, expectedTotal, `${label} total`);
        assert.equal(parsed.status, expectedStatus, `${label} status`);
    }

    for (const pendingText of [
        '提交结果 状态 正在评测 分数 - / 3',
        '提交结果 状态 等待评测 分数 0 / 3',
        '提交结果 状态 Judging 分数 0 / 3',
        '提交结果 状态 评测中 分数 0 / 3'
    ]) {
        assert.equal(parser(pendingText), null, `Pending text must return null: ${pendingText}`);
    }

    // 8. expandSubmissionErrorDetails clicks #pat-down inside modal table and ignores #pat-question / outside
    let downClicks = 0;
    let questionClicks = 0;
    let outsideExpandClicks = 0;
    const makeChevron = (href, onClick) => ({
        disabled: false,
        getAttribute: () => null,
        getClientRects: () => [{}],
        querySelector: s => s === 'use' ? { getAttribute: k => k === 'xlink:href' ? href : null } : null,
        click: onClick
    });
    const downBtn1 = makeChevron('#pat-down', () => downClicks++);
    const downBtn2 = makeChevron('#pat-down', () => downClicks++);
    const questionBtn = makeChevron('#pat-question', () => questionClicks++);
    const outsideDownBtn = makeChevron('#pat-down', () => outsideExpandClicks++);
    const errModal = { controls: [questionBtn, downBtn1, downBtn2] };
    const expandFn = vm.runInNewContext(
        section('    function expandSubmissionErrorDetails(', '    function refreshSubmissionResultButton(') +
        'expandSubmissionErrorDetails',
        {
            submissionResultContainer: () => errModal,
            queryAll: (sel, root) => root === errModal ? errModal.controls : [outsideDownBtn]
        }
    );
    assert.equal(expandFn(), true);
    assert.equal(downClicks, 2, 'Should click #pat-down buttons inside modal table');
    assert.equal(questionClicks, 0, 'Must ignore #pat-question button');
    assert.equal(outsideExpandClicks, 0, 'Must ignore buttons outside result modal');

    // 9. submitCode expands error details and sends status + expanded detail to solveOne on retry
    let expandedNow = false;
    let calls = 0;
    let editorCode = '';
    const prompts = [];
    const ed = {};
    const submitCtx = {
        prepareAIAnswerCache: async () => {},
        activeSolveController: null,
        aiCacheGeneration: 0,
        aiCacheBypassRun: false,
        aiCacheKey: () => 'sql-retry',
        aiCacheRead: () => null,
        aiCacheWrite() {},
        aiCacheRemove() {},
        questionText: () => '查询员工和上级',
        ensureCompilerLanguage: async editor => ({ editor, language: 'sql' }),
        compilerStillMatches: () => true,
        editorEmpty: () => true,
        location: { href: 'https://pintia.cn/problem-sets/2107758640013041664/exam/problems/type/10' },
        state: { running: true, runId: 1, routeRevision: 0, language: 'sql' },
        queryAll: () => [{}],
        document: { documentElement: { contains: () => true } },
        setQuestionProgress() {},
        submissionSnapshot: () => expandedNow
            ? '提交结果 状态 运行时错误 分数 0 / 3 评测详情 测试点 0 ERROR 1054 (42S22): Unknown column e.ReportsTo 提交代码 SELECT ...'
            : '提交结果 状态 运行时错误 分数 0 / 3 提交代码 SELECT ...',
        expandSubmissionErrorDetails: () => { expandedNow = true; return true; },
        closeSubmissionResult() {},
        extractProgramming: () => ({ fullText: '查询员工和上级', problemInfo: '数据库: MySQL' }),
        editableEditor: () => ed,
        isSkipAnswered: () => true,
        getEditorDoc: () => editorCode,
        writeEditor: (_, code) => { editorCode = code; return true; },
        normalizeAnswer: x => x,
        problemImages: () => [],
        resolveLanguage: () => 'sql',
        languageLabel: () => 'SQL',
        waitForSubmitButton: async () => ({ click() {} }),
        sleep: async () => {},
        log() {},
        setStatus() {},
        waitForSubmissionScore: async () => calls === 1
            ? { score: 0, total: 3, status: '运行时错误', feedback: '提交结果 状态 运行时错误 分数 0 / 3' }
            : { score: 3, total: 3, status: '答案正确', feedback: '提交结果 状态 答案正确 分数 3 / 3' }
    };
    const retryPromptFor = vm.runInNewContext(section('    function promptFor(', '    function baseUrl(') + 'promptFor', submitCtx);
    submitCtx.solveOne = async (type, data) => {
        calls++;
        prompts.push(retryPromptFor(type, data, 2));
        return 'SELECT e.LastName FROM Employee e;';
    };
    await vm.runInNewContext(section('    async function submitCode(', '    async function enterCodeProblemFromList(') + 'submitCode("sql_programming")', submitCtx);
    assert.equal(calls, 2);
    assert.match(prompts[1], /评测状态：运行时错误/);
    assert.match(prompts[1], /实际得分：0 \/ 3/);
    assert.match(prompts[1], /Unknown column e\.ReportsTo/, 'Expanded error details must be sent to the API on retry');

    // 10. Two failed attempts skip to the next problem instead of stopping
    {
        let failCalls = 0;
        let failEditorCode = '';
        const failEd = {};
        const failLogs = [];
        const failCtx = {
            prepareAIAnswerCache: async () => {},
            activeSolveController: null,
            aiCacheGeneration: 0,
            aiCacheBypassRun: false,
            aiCacheKey: () => 'sql-two-fail',
            aiCacheRead: () => null,
            aiCacheWrite() {},
            aiCacheRemove() {},
            questionText: () => '难题',
            ensureCompilerLanguage: async editor => ({ editor, language: 'sql' }),
            compilerStillMatches: () => true,
            editorEmpty: () => true,
            location: { href: 'https://pintia.cn/problem-sets/2107758640013041664/exam/problems/type/10' },
            state: { running: true, runId: 1, routeRevision: 0, language: 'sql' },
            queryAll: () => [{}],
            document: { documentElement: { contains: () => true } },
            setQuestionProgress() {},
            submissionSnapshot: () => '提交结果 状态 答案错误 分数 0 / 3',
            expandSubmissionErrorDetails: () => false,
            closeSubmissionResult() {},
            extractProgramming: () => ({ fullText: '难题', problemInfo: '数据库: MySQL' }),
            editableEditor: () => failEd,
            isSkipAnswered: () => true,
            getEditorDoc: () => failEditorCode,
            writeEditor: (_, code) => { failEditorCode = code; return true; },
            normalizeAnswer: x => x,
            problemImages: () => [],
            resolveLanguage: () => 'sql',
            languageLabel: () => 'SQL',
            waitForSubmitButton: async () => ({ click() {} }),
            sleep: async () => {},
            log: msg => failLogs.push(msg),
            setStatus() {},
            waitForSubmissionScore: async () => ({ score: 0, total: 3, status: '答案错误', feedback: '提交结果 状态 答案错误 分数 0 / 3' }),
            solveOne: async () => { failCalls++; return 'SELECT 1;'; }
        };
        const res = await vm.runInNewContext(
            section('    async function submitCode(', '    async function enterCodeProblemFromList(') +
            'submitCode("sql_programming")',
            failCtx
        );
        assert.equal(failCalls, 2);
        assert.equal(res.processed, 1);
        assert.equal(res.fullScore, false);
        assert.equal(res.skipAfterMaxAttempts, true);
        assert.ok(failLogs.some(m => m.includes('自动跳过')));

        // Verify autoSolve advances with goNext() on skipAfterMaxAttempts
        let moves = 0;
        let solved = 0;
        const results = [
            { processed: 1, fullScore: false, skipAfterMaxAttempts: true },
            { processed: 1, fullScore: false }
        ];
        const navCtx = {
            state: { running: true, runId: 1, routeRevision: 0, pageErrors: false, language: 'sql', provider: 'deepseek' },
            PROVIDERS: { deepseek: { name: 'DeepSeek' } },
            location: { href: 'https://pintia.cn/problem-sets/2107758640013041664/exam/problems/type/10' },
            queryAll: () => [{}],
            detectType: () => 'sql_programming',
            typeRoute: () => null,
            setQuestionProgress() {},
            log() {},
            languageLabel: () => 'SQL',
            submitCode: async () => { solved++; return results.shift(); },
            isContinuous: () => true,
            lastPage: () => false,
            goNext: () => { moves++; return true; },
            questionProgress: () => null,
            goNextType: async () => false,
            sleep: async () => {}
        };
        await vm.runInNewContext(
            section('    async function autoSolve()', '    var CSS =') +
            'autoSolve()',
            navCtx
        );
        assert.equal(solved, 2);
        assert.equal(moves, 1, 'autoSolve must call goNext() after skipAfterMaxAttempts');
    }

    // 11. editableEditor skips non-answer/readonly/hidden editors and prefers CodingProblemAnswerForm
    {
        const makeEd = ({ parentClass = 'codeEditor', closestMatch = '', contentEditable = 'true', visible = true, doc = '' } = {}) => ({
            doc,
            parentElement: { className: parentClass },
            closest: sel => sel.split(',').some(p => {
                p = p.trim();
                if (!closestMatch) return false;
                return p.includes(closestMatch) || (p.includes('CodingProblemAnswerForm') && closestMatch === 'CodingProblemAnswerForm');
            }) ? {} : null,
            querySelector: sel => sel === '.cm-content' ? { getAttribute: k => k === 'contenteditable' ? contentEditable : null } : null,
            getClientRects: () => visible ? [{}] : []
        });
        const inMarkdown = makeEd({ closestMatch: '.rendered-markdown' });
        const inModal = makeEd({ closestMatch: '.pc-modal-container' });
        const readOnlyParent = makeEd({ parentClass: 'codeEditor readOnly_p3QDZ' });
        const nonEditable = makeEd({ contentEditable: 'false' });
        const hiddenEd = makeEd({ visible: false });
        const otherEd = makeEd({ doc: '' });
        const formEd = makeEd({ closestMatch: 'CodingProblemAnswerForm', doc: '' });
        const edCtx = {
            queryAll: () => [inMarkdown, inModal, readOnlyParent, nonEditable, hiddenEd, otherEd, formEd],
            editorEmpty: e => String(e.doc || '').trim().length < 2
        };
        const findEditable = vm.runInNewContext(
            section('    function editableEditor(', '    function writeEditor(') +
            'editableEditor',
            edCtx
        );
        assert.equal(findEditable(false), formEd, 'Must skip invalid editors and prefer CodingProblemAnswerForm');
        assert.equal(findEditable(true), formEd, 'Must return empty CodingProblemAnswerForm editor');
        formEd.doc = 'SELECT 1;';
        assert.equal(findEditable(true), otherEd, 'Should fall back to other empty writable editor if form editor is non-empty');
        assert.equal(findEditable(false), formEd, 'Should still prefer CodingProblemAnswerForm when preferEmpty is false');
    }

    // 12. submitCode waits for delayed .cm-editor mount instead of failing immediately
    {
        let waitClock = 0;
        let pollTicks = 0;
        let mounted = false;
        let editorCode = '';
        const delayedEd = {};
        const delayCtx = {
            prepareAIAnswerCache: async () => {},
            activeSolveController: null,
            aiCacheGeneration: 0,
            aiCacheBypassRun: false,
            aiCacheKey: () => 'delayed-ed',
            aiCacheRead: () => null,
            aiCacheWrite() {},
            aiCacheRemove() {},
            questionText: () => '延迟加载编辑器题目',
            ensureCompilerLanguage: async editor => ({ editor, language: 'sql' }),
            compilerStillMatches: () => true,
            editorEmpty: () => true,
            location: { href: 'https://pintia.cn/problem-sets/2107758640013041664/exam/problems/type/10' },
            state: { running: true, runId: 1, routeRevision: 0, language: 'sql' },
            queryAll: () => [{}],
            document: { documentElement: { contains: () => true } },
            Date: { now: () => waitClock },
            setQuestionProgress() {},
            submissionSnapshot: () => '',
            expandSubmissionErrorDetails: () => false,
            closeSubmissionResult() {},
            extractProgramming: () => ({ fullText: '延迟加载编辑器题目', problemInfo: '数据库: MySQL' }),
            editableEditor: () => mounted ? delayedEd : null,
            isSkipAnswered: () => true,
            getEditorDoc: () => editorCode,
            writeEditor: (_, code) => { editorCode = code; return true; },
            normalizeAnswer: x => x,
            problemImages: () => [],
            resolveLanguage: () => 'sql',
            languageLabel: () => 'SQL',
            waitForSubmitButton: async () => ({ click() {} }),
            sleep: async ms => {
                waitClock += ms;
                if (!mounted && ++pollTicks >= 3) mounted = true;
            },
            log() {},
            setStatus() {},
            waitForSubmissionScore: async () => ({ score: 3, total: 3, status: '答案正确', feedback: '提交结果 状态 答案正确 分数 3 / 3' }),
            solveOne: async () => 'SELECT 1;'
        };
        const res = await vm.runInNewContext(
            section('    async function submitCode(', '    async function enterCodeProblemFromList(') +
            'submitCode("sql_programming")',
            delayCtx
        );
        assert.equal(mounted, true, 'Must wait for delayed editor mount');
        assert.ok(pollTicks >= 3, 'Must poll until editor mounts');
        assert.equal(res.fullScore, true);
    }

    // 13. AI request timeout (120s) skips current problem and continues; non-timeout errors rethrow
    {
        const timeoutLogs = [];
        const makeTimeoutCtx = (solveImpl) => ({
            prepareAIAnswerCache: async () => {},
            activeSolveController: null,
            aiCacheGeneration: 0,
            aiCacheBypassRun: false,
            aiCacheKey: () => 'timeout-test',
            aiCacheRead: () => null,
            aiCacheWrite() {},
            aiCacheRemove() {},
            questionText: () => '超时题目',
            ensureCompilerLanguage: async editor => ({ editor, language: 'sql' }),
            compilerStillMatches: () => true,
            editorEmpty: () => true,
            location: { href: 'https://pintia.cn/problem-sets/2107758640013041664/exam/problems/type/10' },
            state: { running: true, runId: 1, routeRevision: 0, language: 'sql' },
            queryAll: () => [{}],
            document: { documentElement: { contains: () => true } },
            setQuestionProgress() {},
            submissionSnapshot: () => '',
            expandSubmissionErrorDetails: () => false,
            closeSubmissionResult() {},
            extractProgramming: () => ({ fullText: '超时题目', problemInfo: '数据库: MySQL' }),
            editableEditor: () => ({}),
            isSkipAnswered: () => true,
            getEditorDoc: () => '',
            writeEditor: () => true,
            normalizeAnswer: x => x,
            problemImages: () => [],
            resolveLanguage: () => 'sql',
            languageLabel: () => 'SQL',
            waitForSubmitButton: async () => ({ click() {} }),
            sleep: async () => {},
            log: msg => timeoutLogs.push(msg),
            setStatus() {},
            waitForSubmissionScore: async () => null,
            solveOne: solveImpl
        });

        const timeoutRes = await vm.runInNewContext(
            section('    async function submitCode(', '    async function enterCodeProblemFromList(') +
            'submitCode("sql_programming")',
            makeTimeoutCtx(async () => { throw new Error('AI 请求失败：请求超时（120 秒）'); })
        );
        assert.equal(timeoutRes.processed, 0);
        assert.equal(timeoutRes.fullScore, false);
        assert.equal(timeoutRes.skipAfterTimeout, true);
        assert.ok(timeoutLogs.some(m => m.includes('请求超时') && m.includes('自动跳过')));

        // Non-timeout error must still rethrow
        await assert.rejects(
            vm.runInNewContext(
                section('    async function submitCode(', '    async function enterCodeProblemFromList(') +
                'submitCode("sql_programming")',
                makeTimeoutCtx(async () => { throw new Error('AI 返回为空'); })
            ),
            /AI 返回为空/
        );

        // autoSolve calls goNext() on skipAfterTimeout
        let moves = 0;
        let solved = 0;
        const results = [
            { processed: 0, fullScore: false, skipAfterTimeout: true },
            { processed: 1, fullScore: false }
        ];
        await vm.runInNewContext(
            section('    async function autoSolve()', '    var CSS =') +
            'autoSolve()',
            {
                state: { running: true, runId: 1, routeRevision: 0, pageErrors: false, language: 'sql', provider: 'deepseek' },
                PROVIDERS: { deepseek: { name: 'DeepSeek' } },
                location: { href: 'https://pintia.cn/problem-sets/2107758640013041664/exam/problems/type/10' },
                queryAll: () => [{}],
                detectType: () => 'sql_programming',
                typeRoute: () => null,
                setQuestionProgress() {},
                log() {},
                languageLabel: () => 'SQL',
                submitCode: async () => { solved++; return results.shift(); },
                isContinuous: () => true,
                lastPage: () => false,
                goNext: () => { moves++; return true; },
                questionProgress: () => null,
                goNextType: async () => false,
                sleep: async () => {}
            }
        );
        assert.equal(solved, 2);
        assert.equal(moves, 1, 'autoSolve must call goNext() after skipAfterTimeout');
    }

    console.log('PASS: SQL type/language support, SQL prompt metadata, list auto-entry, 2s result-modal auto-refresh, error status/detail retry feedback, auto-skip after 2 failed attempts, hardened/delayed editor detection, and timeout auto-skip');
})().catch(e => {
    console.error(e);
    process.exitCode = 1;
});
