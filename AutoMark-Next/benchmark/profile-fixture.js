window.prepareProfile = ({ size, depth, scenario }) => {
 const app = document.getElementById('app');
 const textScenario = scenario === 'text';
 const rowText = (index, version) => 'Produit ' + index + ' · version ' + version;
 const row = (index, version = 0) => ({ textContent: rowText(index, version) });
 const items = Array.from({ length: size }, (_, index) => row(index, textScenario ? '{{ version }}' : 0));
 const chunk = Math.min(10, Math.floor(size / 2));
 const middle = Math.floor(size / 2) - 1;
 let nextIndex = size;
 let frames = { ulList: { li: items } };
 for (let level = 0; level < depth; level++) frames = { ['divLayer' + level]: frames };
 const button = (name, onclick) => ({ textContent: name, onclick });
 const options = { el: '#app', frames };
 if (scenario === 'mount' || scenario === 'mountCost') options.dataActions = {};
 if (scenario === 'mountCost') frames.ulList.className = 'mount-list';

 if (textScenario) {
  frames.pCounter = { textContent: 'Clics : {{ count }}' };
  frames.buttonLocal = button('local', '{{ increment }}');
  frames.buttonCatalog = button('catalog', '{{ refresh }}');
  options.data = { count: 0, version: 0 };
  options.dataActions = {
   increment: ({ count }) => ({ count: count + 1 }),
   refresh: ({ version }) => ({ version: version + 1 }),
  };
 } else if (scenario === 'resize') {
  frames.buttonAdd = button('add', () => {
   for (let index = 0; index < chunk; index++) items.push(row(nextIndex++));
  });
  frames.buttonRemove = button('remove', () => items.splice(-chunk));
 } else if (scenario === 'reorder') {
  frames.buttonReverse = button('reverse', () => items.reverse());
  frames.buttonSwap = button('swap', () => {
   const left = items[middle];
   items[middle] = items[middle + 1];
   items[middle + 1] = left;
  });
 } else if (scenario === 'memory') {
  frames.buttonClear = button('clear', () => { items.length = 0; });
 }

 let list;
 let counter;
 let count = 0;
 let version = 0;
 let expected = Array.from({ length: size }, (_, index) => index);
 let nextExpected = size;
 let records = new Map();

 function checkRows() {
  const children = [...list.children];
  if (children.length !== expected.length) throw new Error('Incorrect row count');
  const nextRecords = new Map();
  const ids = new Set();
  for (const [offset, index] of expected.entries()) {
   const node = children[offset];
   const previous = records.get(index);
   if (node.tagName !== 'LI' || node.childElementCount || node.textContent !== rowText(index, version)) {
    throw new Error('Incorrect content at row ' + offset);
   }
   if (scenario !== 'memory') {
    if (!node.id || ids.has(node.id) || previous && (previous.node !== node || previous.id !== node.id)) {
     throw new Error('Incorrect node identity at row ' + index);
    }
    ids.add(node.id);
    nextRecords.set(index, { node, id: node.id });
   }
  }
  for (const [index, { node, id }] of records) {
   if (!nextRecords.has(index) && (node.isConnected || document.getElementById(id))) {
    throw new Error('Removed row still in DOM: ' + index);
   }
  }
  records = nextRecords;
 }

 function measure(target, options, action) {
  return new Promise((resolve, reject) => {
   const observer = new MutationObserver(() => {
    const elapsed = performance.now() - start;
    observer.disconnect();
    clearTimeout(timeout);
    resolve(elapsed);
   });
   const timeout = setTimeout(() => {
    observer.disconnect();
    reject(new Error('Expected DOM mutation did not occur'));
   }, 10000);
   observer.observe(target, options);
   const start = performance.now();
   action();
  });
 }

 const textMutations = { subtree: true, childList: true, characterData: true };
 return {
  async mount() {
   const elapsed = await measure(app, { subtree: true, childList: true }, () => new AutoMark(options));
   list = app.querySelector('ul');
   counter = app.querySelector('p');
   let ancestor = list.parentElement;
   for (let level = 0; level < depth; level++) {
    if (ancestor === app || ancestor.tagName !== 'DIV' || ancestor.childElementCount !== 1) {
     throw new Error('Incorrect list nesting at level ' + level);
    }
    ancestor = ancestor.parentElement;
   }
   if (ancestor !== app) throw new Error('Incorrect list container');
   checkRows();
   if (textScenario && counter.textContent !== 'Clics : 0') throw new Error('Incorrect initial counter');
   await new Promise(resolve => setTimeout(resolve, 0));
   return elapsed;
  },
  async update(operation) {
   if (operation === 'add') {
    for (let index = 0; index < chunk; index++) expected.push(nextExpected++);
   } else if (operation === 'remove') {
    expected.splice(-chunk);
   } else if (operation === 'reverse') {
    expected.reverse();
   } else if (operation === 'swap') {
    [expected[middle], expected[middle + 1]] = [expected[middle + 1], expected[middle]];
   } else if (operation === 'local') {
    count++;
   } else if (operation === 'catalog') {
    version++;
   }
   const button = [...app.querySelectorAll('button')].find(node => node.textContent === operation);
   const target = operation === 'local' ? counter : operation === 'catalog' ? list.lastElementChild : list;
   const mutations = target === list ? { childList: true } : textMutations;
   const elapsed = await measure(target, mutations, () => button.click());
   checkRows();
   if (counter && counter.textContent !== 'Clics : ' + count) throw new Error('Incorrect counter');
   return elapsed;
  },
 };
};

window.prepareRetention = async size => {
 const items = [];
 const references = [];
 const app = document.getElementById('app');
 new AutoMark({
  el: '#app',
  frames: {
   ulRetention: { className: 'retention-list', li: items },
   buttonGrow: {
    textContent: 'Grow',
    onclick() {
     for (let index = 0; index < size; index++) items.push({ textContent: String(index) });
    },
   },
   buttonClear: {
    textContent: 'Clear',
    onclick() { items.length = 0; },
   },
  },
 });
 await new Promise(resolve => setTimeout(resolve, 0));
 const list = app.querySelector('ul');
 const [growButton, clearButton] = app.querySelectorAll('button');
 const sampleIndexes = [...new Set([0, Math.floor(size / 2), size - 1])];
 function grow() {
  growButton.click();
  if (list.children.length !== size) throw new Error('Incomplete growth');
  for (let index = 0; index < size; index++) {
   if (list.children[index].textContent !== String(index)) throw new Error('Incorrect row at ' + index);
  }
 }
 async function clear() {
  const sample = sampleIndexes.map(index => list.children[index]);
  references.push(...sample.map(node => new WeakRef(node)));
  clearButton.click();
  if (list.children.length !== 0 || sample.some(node => node.isConnected)) throw new Error('Incomplete removal');
  await new Promise(resolve => setTimeout(resolve, 0));
 }
 return {
  grow,
  clear,
  async cycle() {
   grow();
   await clear();
  },
  checkReferences() {
   return {
    sampledRows: references.length,
    survivingSamples: references.filter(reference => reference.deref() !== undefined).length,
   };
  },
 };
};


window.prepareDestruction = () => {
 const host = document.getElementById('app');
 const existing = document.createElement('p');
 host.append(existing);
 const nodes = [];
 const dataObjects = [];
 return {
  async run(cycles) {
   for (let cycle = 0; cycle < cycles; cycle++) {
    const data = { text: 'Output' };
    const app = AutoMark({
     el: '#app',
     data,
     css: { classdisposalProbe: { color: 'red' } },
     frames: { buttonProbe: {
      textContent: '{{ text }}',
      onclick() {
       AutoMark.setTimeout(() => { throw new Error('Disposed timer fired'); }, 10);
      },
     } },
    });
    const button = host.querySelector('button');
    if (button?.textContent !== 'Output') throw new Error('Incomplete mount');
    nodes.push(new WeakRef(button));
    dataObjects.push(new WeakRef(data));
    button.click();
    app.destroy();
    if (host.childNodes.length !== 1 || host.firstChild !== existing || document.head.querySelector('style')) {
     throw new Error('Incomplete disposal');
    }
    await new Promise(resolve => setTimeout(resolve, 0));
   }
  },
  checkReferences() {
   return {
    nodes: nodes.filter(node => node.deref() !== undefined).length,
    data: dataObjects.filter(data => data.deref() !== undefined).length,
   };
  },
 };
};
