// Traverse est un centre d'exploitation fictif. Chaque fonction renvoie des frames.
const trains = [
 { code: 'TR 204', route: 'Lyon → Chambéry', time: '08:42', platform: 'B', state: 'À l’heure' },
 { code: 'TR 118', route: 'Lyon → Grenoble', time: '08:51', platform: 'D', state: 'Retard · 12 min' },
 { code: 'TR 316', route: 'Annecy → Aix-les-Bains', time: '09:03', platform: 'A', state: 'Embarquement' },
 { code: 'TR 420', route: 'Valence → Lyon', time: '09:18', platform: 'C', state: 'À l’heure' },
];

function links(items) {
 return Object.fromEntries(items.map(([name, label, href]) => [
  'a' + name, { href, textContent: label },
 ]));
}

function departures(entries) {
 const headings = ['Train', 'Trajet', 'Départ', 'Voie', 'État'];
 return {
  className: 'panel departures',
  header: { h2: 'Prochains départs', p: 'Horaire local · service du matin' },
  divTable: {
   className: 'table-scroll',
   table: {
    caption: { className: 'sr-only', textContent: 'Départs planifiés du réseau Traverse' },
    thead: { tr: Object.fromEntries(headings.map((label, i) => [
     'thColumn' + i, { scope: 'col', textContent: label },
    ])) },
    tbody: Object.fromEntries(entries.map((train, i) => [
     'trTrain' + i, {
      ['thCode' + i]: { scope: 'row', textContent: train.code },
      ['tdRoute' + i]: train.route,
      ['tdTime' + i]: train.time,
      ['tdPlatform' + i]: train.platform,
      ['tdState' + i]: train.state,
     },
    ])),
   },
  },
 };
}

function lineStatus(id, name, detail, state) {
 return {
  className: 'line-status',
  ['strongStrongLine' + id]: { textContent: name },
  ['spanSpanLine' + id]: { textContent: detail },
  ['smallSmallLine' + id]: { textContent: state },
 };
}

const frames = {
 headerBar: {
  className: 'topbar',
  aBrand: { className: 'brand', href: '#overview', textContent: 'Traverse' },
  p: 'Exploitation ferroviaire · Réseau Sud-Est',
  span: { className: 'snapshot', textContent: 'Données fictives' },
 },
 divWorkspace: {
  className: 'workspace',
  asideSidebar: {
   className: 'sidebar',
   nav: {
    'aria-label': ['Navigation principale'],
    ...links([
     ['NavOverview', 'Vue d’ensemble', '#overview'],
     ['NavDepartures', 'Départs', '#departures'],
     ['NavIncidents', 'Incidents', '#incidents'],
     ['NavHandover', 'Relève', '#handover'],
    ]),
   },
   divShift: { strong: 'Poste de jour', p: '06:00–14:00 · Secteur Rhône-Alpes' },
  },
  mainOverview: {
   className: 'main',
   headerIntro: {
    className: 'intro',
    h1: 'Supervision du réseau',
    p: 'Suivre les départs, les perturbations et la relève de l’équipe.',
   },
   sectionSnapshot: {
    className: 'metrics',
    'aria-label': ['Indicateurs du réseau'],
    articleMetricTrains: { pMetricLabelTrains: 'Trains en circulation', strongMetricValueTrains: '24' },
    articleMetricPunctuality: { pMetricLabelPunctuality: 'Ponctualité du matin', strongMetricValuePunctuality: '96 %' },
    articleMetricIncidents: { pMetricLabelIncidents: 'Incident ouvert', strongMetricValueIncidents: '1' },
   },
   divOperations: {
    className: 'operations',
    sectionDepartures: departures(trains),
    asideIncidents: {
     className: 'panel incident',
     h2: 'Incident en cours',
     pTitle: { className: 'incident-title', textContent: 'Signalisation à Lyon Part-Dieu' },
     pDescription: 'Le départ TR 118 est décalé de 12 minutes. La voie D reste accessible.',
     buttonAcknowledge: {
      type: 'button',
      textContent: 'Confirmer la prise en charge',
      onclick(event) {
       this.incidentStatus = 'Prise en charge confirmée';
       event.currentTarget.disabled = true;
      },
     },
     pStatus: { role: 'status', textContent: '{{ incidentStatus }}' },
    },
   },
   divSupport: {
    className: 'operations support',
    sectionLines: {
     className: 'panel',
     h2: 'État des lignes',
     ul: {
      liAlpine: lineStatus('Alpine', 'Alpine', 'Lyon · Chambéry', 'Normal'),
      liIsere: lineStatus('Isere', 'Isère', 'Lyon · Grenoble', 'Perturbé'),
      liLakes: lineStatus('Lakes', 'Des Lacs', 'Annecy · Aix-les-Bains', 'Normal'),
     },
    },
    sectionHandover: {
     className: 'panel handover',
     h2: 'Relève',
     details: {
      summary: 'Consignes pour l’équipe suivante',
      ol: {
       liSignals: 'Confirmer la remise en service de la signalisation.',
       liHandoverPlatform: 'Vérifier la disponibilité de la voie D à 09:15.',
       liReport: 'Transmettre le récapitulatif au poste régional.',
      },
     },
    },
   },
  },
 },
 footer: { className: 'footer', p: 'Traverse · Exemple de structure avec AutoMark.js' },
};

new AutoMark({
 el: '#app',
 data: { incidentStatus: 'En attente de confirmation' },
 frames,
 methods: {
  onready() {
   // Keep AutoMark's internal IDs for rendering and expose separate link targets.
   for (const [selector, target] of [
    ['.main', 'overview'], ['.departures', 'departures'],
    ['.incident', 'incidents'], ['.handover', 'handover'],
   ]) {
    const anchor = document.createElement('span');
    anchor.id = target;
    anchor.className = 'section-anchor';
    document.querySelector('#app ' + selector).prepend(anchor);
   }
  },
 },
});
