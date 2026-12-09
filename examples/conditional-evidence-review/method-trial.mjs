// Read-only trial for the bounded declaration method in the native example.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { checkDeclarations, sha256 } from '../native-method-use/check-declarations.mjs';

const method = { version: 'package-declarations.v1', purpose: 'declared-platform-fit' };
const targetKeys = ['node', 'os', 'cpu'];

export function previousObservation(task) {
  return checkDeclarations(task.prior_manifest, task.prior_target, method);
}

export function compareMethod(task, previous) {
  function advice(action, reason, outcome = null) {
    return { action, outcome, reason };
  }
  if (task.authorized !== true || task.share !== 'current') {
    return advice('access_or_source', 'Check current permission and the shared source before using it.');
  }
  if (task.question === 'runtime') {
    return advice('need_runtime', 'Obtain a runtime observation for the requested installation and target.');
  }
  if (task.question !== 'declaration' || task.method_version !== method.version) {
    return advice('unsupported_method', 'Review the procedure and its version for this question.');
  }
  if (typeof task.current_manifest !== 'string' || !task.current_manifest.trim() ||
      !targetKeys.every(key => typeof task.current_target?.[key] === 'string' && task.current_target[key].trim())) {
    return advice('need_inputs', 'Identify the current manifest and its named Node, OS and CPU target.');
  }
  const sameTarget = previous?.target && targetKeys.every(key => previous.target[key] === task.current_target[key]);
  if (sameTarget && previous.input_sha256 === sha256(task.current_manifest) &&
      ['declared_fit', 'declared_mismatch'].includes(previous.outcome)) {
    return advice('reuse_observation', 'The reviewed manifest bytes, target and declaration method match.', previous.outcome);
  }
  const checked = checkDeclarations(task.current_manifest, task.current_target, method);
  if (checked.outcome === 'not_applicable') {
    return advice('unsupported_declarations', 'Select a method that can interpret the supplied declarations and target.');
  }
  return advice('rerun_method', 'Check the current inputs with the shared procedure and cite the new report.', checked.outcome);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const source = process.argv[2] ?? new URL('./reference/method-cases.json', import.meta.url);
  const tasks = JSON.parse(await readFile(source, 'utf8'));
  const result = tasks.map(task => {
    // The prior report in these cases was recorded when access was granted.
    // A task with unavailable access receives no material from the former work.
    const previous = task.authorized && task.share === 'current' ? previousObservation(task) : null;
    return { id: task.id, ...compareMethod(task, previous) };
  });
  if (process.argv[2]) {
    console.log(JSON.stringify(result, null, 2));
  } else {
    const expected = JSON.parse(await readFile(new URL('./reference/method-expected.json', import.meta.url), 'utf8'));
    assert.deepEqual(result.map(row => row.id).sort(), Object.keys(expected).sort());
    const counts = {};
    for (const {id, action, outcome} of result) {
      assert.deepEqual([action, outcome], [expected[id].action, expected[id].outcome], id);
      counts[action] = (counts[action] ?? 0) + 1;
    }
    console.log(JSON.stringify({ matched: result.length, actions: counts }, null, 2));
  }
}
