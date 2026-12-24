const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const { parseHTML } = require('linkedom');

const beta = fs.readFileSync('PNC-2.2.0-beta.1.user.js', 'utf8');
assert.match(beta, /^\/\/ @version\s+2\.2\.0-beta\.18$/m);
const official = fs.readFileSync('PNC.user.js', 'utf8');
assert.match(official, /queryAll\('\.cm-widgetBuffer \+ span input'\)/);
assert.doesNotMatch(official, /sequence traces/);

const start = beta.indexOf('    function queryAll(');
const end = beta.indexOf('    function promptFor(');
assert.ok(start >= 0 && end > start, 'fill grouping helpers missing');

const html = `<!DOCTYPE html><html><body>
<div class="space-y-4" id="code-problem">
  <div class="rendered-markdown">直接插入排序。</div>
  <div class="cm-editor"><div class="cm-content"><div class="cm-line">for(<img class="cm-widgetBuffer"><span><input value="j=i-1"></span>;--j)</div></div></div>
</div>
<div class="space-y-4" id="trace-problem">
  <div class="rendered-markdown">
    <p>本题要求给出希尔排序对给定初始序列进行排序的分步结果。将每步结果填在下列空中。</p>
    <table><tbody>
      <tr><td>增量7排序后</td><td><span id="blank12" data-blank-index="0"><input data-e2e="blankProblemAnswerInput0" value=""></span></td></tr>
      <tr><td>增量3排序后</td><td><span id="blank13" data-blank-index="1"><input data-e2e="blankProblemAnswerInput1" value=""></span></td></tr>
    </tbody></table>
  </div>
</div>
<div id="pta-root"><input value="panel"></div>
</body></html>`;

const { document } = parseHTML(html);
const context = { document, Array, String };
vm.createContext(context);
vm.runInContext(beta.slice(start, end) + '\nthis.groupProgramFills = groupProgramFills; this.groupFillInputs = groupFillInputs;', context);

const groups = context.groupProgramFills();
assert.equal(groups.length, 2);
assert.equal(groups[0].inputs.length, 1);
assert.equal(groups[0].inputs[0].value, 'j=i-1');
assert.ok(groups[0].editor);
assert.equal(groups[1].inputs.length, 2);
assert.equal(groups[1].editor, null);
assert.equal(groups[1].inputs[0].getAttribute('data-e2e'), 'blankProblemAnswerInput0');
assert.equal(groups[1].inputs[1].getAttribute('data-e2e'), 'blankProblemAnswerInput1');
assert.equal(document.querySelectorAll('.cm-widgetBuffer + span input').length, 1);

const answerStart = beta.indexOf('    function parseAnswer(');
const answerEnd = beta.indexOf('    function writeChoice(');
assert.ok(answerStart >= 0 && answerEnd > answerStart, 'fill answer helpers missing');
const answerContext = {};
vm.createContext(answerContext);
vm.runInContext(beta.slice(answerStart, answerEnd) + '\nthis.fillAnswerParts = fillAnswerParts; this.normalizeAnswer = normalizeAnswer;', answerContext);
assert.equal(JSON.stringify(answerContext.fillAnswerParts('3 5 1 6 2 4 8 7 9\n1 3 2 5 4 6 7 8 9', 2)), JSON.stringify(['3 5 1 6 2 4 8 7 9', '1 3 2 5 4 6 7 8 9']));
assert.equal(JSON.stringify(answerContext.fillAnswerParts('3 5 1 6 2 4 8 7 9 | 1 3 2 5 4 6 7 8 9', 2)), JSON.stringify(['3 5 1 6 2 4 8 7 9', '1 3 2 5 4 6 7 8 9']));
assert.equal(answerContext.normalizeAnswer('3 5 1 6 2 4 8 7 9\n1 3 2 5 4 6 7 8 9'), '1 3 2 5 4 6 7 8 9');

const jobStart = beta.indexOf('    function concurrentJob(');
const jobEnd = beta.indexOf('    var pendingPageWrites');
assert.ok(jobStart >= 0 && jobEnd > jobStart, 'concurrent job helper missing');
function filledJob(skip) {
    const input = { value: 'j=i-1', disabled: false, readOnly: false };
    const problem = { contains: () => true };
    const context = {
        isSkipAnswered: () => skip,
        selected: () => false,
        questionText: () => '直接插入排序。',
        extractOptions: () => null,
        problemImages: () => [],
        resolveLanguage: () => 'c',
        getEditorDoc: () => 'for(______)',
        state: { language: 'c' },
        document: { documentElement: { contains: () => true } }
    };
    vm.createContext(context);
    vm.runInContext(beta.slice(jobStart, jobEnd) + '\nthis.concurrentJob = concurrentJob;', context);
    return context.concurrentJob({ problem, inputs: [input], editor: {} }, 'program_fill', 0, null);
}
assert.equal(filledJob(true), null);
assert.equal(filledJob(false).inputs.length, 1);
assert.match(beta, /aiCacheBypassRun = true;/);

console.log('PASS program-fill grouping keeps code blanks and statement blanks');
