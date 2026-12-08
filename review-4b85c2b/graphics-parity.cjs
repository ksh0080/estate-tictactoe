const assert = require('node:assert/strict');
const {execFileSync} = require('node:child_process');
const fs = require('node:fs');
const vm = require('node:vm');

const old = execFileSync('git', ['show', 'e4fef52:assets/game.js'], {encoding: 'utf8'});
const oldPresentation = execFileSync('git', ['show', 'e4fef52:assets/property-presentation.js'], {encoding: 'utf8'});
const previous = vm.createContext({});
vm.runInContext(old.slice(old.indexOf('const paths='), old.indexOf('const dialog ='))
  + oldPresentation.slice(oldPresentation.indexOf('function workToken'), oldPresentation.indexOf('function renderDeveloperCards')), previous);
const current = vm.createContext({});
vm.runInContext(fs.readFileSync('assets/game-graphics.js', 'utf8'), current);

for (let type = 0; type < 4; type++) {
  for (let level = 0; level <= 3; level++) {
    for (const stopped of [true, false]) {
      const call = `coin(50,50,31.25,${type},${level},${stopped})`;
      assert.equal(vm.runInContext(call,current), vm.runInContext(call,previous));
    }
  }
}
for (const amount of [0, 1]) {
  const call = `workToken(${amount})`;
  assert.equal(vm.runInContext(call,current), vm.runInContext(call,previous));
}
console.log('32 coin SVG variants and 2 work token variants byte-for-byte equal to baseline');
