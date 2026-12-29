const query = new URLSearchParams(location.search);
const rowCount = Number(query.get('rows') || 100);
const rows = Array.from({ length: rowCount }, (_, index) => 'Produit ' + (index + 1));
const heading = 'Tableau de bord';
const incrementLabel = 'Incrémenter le compteur';
const updateLabel = 'Changer la version du catalogue';
const product = (name, version) => name + ' · version ' + version;

function mountAutoMark(useDataActions, useFunctions) {
 const options = {
  el: '#app',
  data: { count: 0, version: 0 },
  frames: {
   h1: heading,
   buttonIncrement: { textContent: incrementLabel, onclick: '{{ increment }}' },
   buttonUpdate: { textContent: updateLabel, onclick: '{{ updateCatalog }}' },
   p: useFunctions ? function (ctx = this) { return 'Clics : ' + ctx.count; } : 'Clics : {{ count }}',
   ul: {
    li: rows.map(name => ({
     textContent: useFunctions
      ? function (ctx = this) { return product(name, ctx.version); }
      : product(name, '{{ version }}'),
    })),
   },
  },
 };
 if (useDataActions) {
  options.dataActions = {
   increment: ({ count }) => ({ count: count + 1 }),
   updateCatalog: ({ version }) => ({ version: version + 1 }),
  };
 } else {
  options.methods = {
   increment() { this.count++; },
   updateCatalog() { this.version++; },
  };
 }
 new AutoMark(options);
}

function mountVue() {
 const Dashboard = {
  data: () => ({ count: 0, version: 0, rows, heading, incrementLabel, updateLabel }),
  template: `
   <h1>{{ heading }}</h1>
   <button @click="count++">{{ incrementLabel }}</button>
   <button @click="version++">{{ updateLabel }}</button>
   <p>Clics : {{ count }}</p>
   <ul><li v-for="name in rows" :key="name">{{ name }} · version {{ version }}</li></ul>
  `,
 };
 Vue.createApp(Dashboard).mount('#app');
}

function mountReact() {
 const { createElement: h, Fragment, memo, useState } = React;
 const Catalog = memo(function Catalog({ version }) {
  return h('ul', null, rows.map(name => h('li', { key: name }, product(name, version))));
 });
 function Dashboard() {
  const [count, setCount] = useState(0);
  const [version, setVersion] = useState(0);
  return h(Fragment, null,
   h('h1', null, heading),
   h('button', { onClick: () => setCount(value => value + 1) }, incrementLabel),
   h('button', { onClick: () => setVersion(value => value + 1) }, updateLabel),
   h('p', null, 'Clics : ' + count),
   h(Catalog, { version }),
  );
 }
 ReactDOM.createRoot(document.getElementById('app')).render(h(Dashboard));
}

const app = document.getElementById('app');
const framework = document.documentElement.dataset.framework;
const mountStart = performance.now();
const observer = new MutationObserver(() => {
 if (app.getElementsByTagName('li').length === rowCount && app.querySelector('p')?.textContent === 'Clics : 0') {
  window.benchmarkMount = performance.now() - mountStart;
  observer.disconnect();
 }
});
observer.observe(app, { subtree: true, childList: true, characterData: true });
if (framework === 'vue') mountVue();
else if (framework === 'react') mountReact();
else mountAutoMark(
 framework === 'automark-after' || document.documentElement.hasAttribute('data-before-data-actions'),
 document.documentElement.hasAttribute('data-js-bindings'),
);
