import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { chromium } from 'playwright-core'
import { createServer } from 'vitepress'

let server
let browser
let base

before(async () => {
  await import('./bundle.mjs')
  server = await createServer('docs', { host: '127.0.0.1', port: 0 })
  await server.listen()
  base = 'http://127.0.0.1:' + server.httpServer.address().port
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH })
})

after(async () => {
  await browser?.close()
  await server?.close()
})

test('les démonstrations du site utilisent le moteur et le routeur', async () => {
  const page = await browser.newPage()
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  try {
    await page.goto(base)
    const hello = page.frameLocator('iframe[title="Interface Hello World interactive"]')
    await hello.getByRole('heading', { name: 'Hello World!' }).waitFor()
    await hello.getByRole('textbox').fill('Camille')
    await hello.getByRole('textbox').press('Tab')
    await hello.getByRole('heading', { name: 'Hello Camille!' }).waitFor()

    await page.goto(base + '/guide/reactivity')
    const counter = page.frameLocator('iframe[title="Compteur interactif"]')
    await counter.getByRole('button', { name: '+1' }).click()
    await counter.getByText('Compteur : 1', { exact: true }).waitFor()
    await counter.getByRole('button', { name: 'Réinitialiser' }).click()
    await counter.getByText('Compteur : 0', { exact: true }).waitFor()

    await page.goto(base + '/router/')
    const modular = page.frameLocator('iframe[title="Catalogue modulaire AutoMark"]')
    const link = modular.getByRole('link', { name: 'Voir la lampe' })
    assert.match(await link.getAttribute('href'), /#\/products\/42$/)
    await link.click()
    await modular.getByRole('heading', { name: 'Produit 42' }).waitFor()
    assert.deepEqual(await modular.locator('main').evaluate(node => ({
      title: node.ownerDocument.title,
      focused: node.ownerDocument.activeElement === node,
      tabIndex: node.getAttribute('tabindex'),
    })), { title: 'Produit 42 · Boutique', focused: true, tabIndex: '-1' })
    await modular.getByRole('button', { name: 'Ajouter', exact: true }).click()
    await modular.getByRole('status').getByText('Quantité : 1').waitFor()
    await modular.getByRole('button', { name: 'Revenir au catalogue' }).click()
    await link.click()
    await modular.getByRole('status').getByText('Quantité : 0').waitFor()

    const router = page.frameLocator('iframe[title="Catalogue avec navigation"]')
    await router.getByRole('link', { name: 'Produit 42', exact: true }).click()
    await router.getByText('Produit 42 · stock', { exact: true }).waitFor()
    await router.getByRole('button', { name: 'Ajouter une unité' }).click()
    await router.getByRole('status').getByText('Quantité : 1').waitFor()
    await router.getByRole('link', { name: 'Catalogue', exact: true }).click()
    await router.getByRole('heading', { name: 'Catalogue' }).waitFor()
    await router.getByRole('link', { name: 'Produit 42 · Lampe' }).click()
    await router.getByRole('status').getByText('Quantité : 0').waitFor()
    await router.locator('main').evaluate(node => { node.ownerDocument.defaultView.location.hash = '#/inconnue' })
    await router.getByRole('heading', { name: 'Page introuvable' }).waitFor()
    assert.deepEqual(errors, [])
  } finally {
    await page.close()
  }
})

test('le Playground affiche les interactions, le DOM et les erreurs', async () => {
  const page = await browser.newPage()
  try {
    await page.goto(base + '/playground/')
    const playground = page.frameLocator('iframe[title="Éditeur JavaScript et aperçu AutoMark"]')
    const preview = playground.frameLocator('#preview')
    await preview.getByRole('button', { name: '+1' }).click()
    await playground.locator('#html').getByText('Compteur : 1', { exact: false }).waitFor()
    await playground.getByRole('textbox', { name: 'JavaScript' }).fill(
      'AutoMark({ el: "#app", frames: { h1: "Bonjour" } })',
    )
    await playground.getByRole('button', { name: 'Exécuter' }).click()
    await preview.getByRole('heading', { name: 'Bonjour' }).waitFor()
    await playground.getByRole('textbox', { name: 'JavaScript' }).fill('throw Error("Exemple invalide")')
    await playground.getByRole('button', { name: 'Exécuter' }).click()
    await playground.getByRole('status').getByText('Exemple invalide').waitFor()
  } finally {
    await page.close()
  }
})

test('le guide reproduit les frames, les listes, Xmodel et les styles documentés', async () => {
  const page = await browser.newPage()
  const errors = []
  page.on('pageerror', error => errors.push(error.message))

  try {
    await page.goto(base + '/guide/frames')
    const named = page.frameLocator('iframe[title="Un titre modifiable par deux boutons"]')
    await named.getByRole('button', { name: 'Renommer le titre' }).click()
    await named.getByRole('heading', { name: 'Inventaire du magasin', level: 1 }).waitFor()
    await named.getByRole('button', { name: 'Rétablir le titre' }).click()
    await named.getByRole('heading', { name: 'Inventaire', exact: true }).waitFor()
    await named.getByRole('button', { name: 'Ajouter une note' }).click()
    await named.getByText('Stock mis à jour.', { exact: true }).waitFor()
    await named.getByRole('button', { name: 'Retirer la note' }).click()
    await named.getByText('Stock mis à jour.', { exact: true }).waitFor({ state: 'detached' })

    await page.goto(base + '/guide/lists')
    const numbered = page.frameLocator('iframe[title="Liste produite par trois clés numérotées"]')
    await numbered.getByText('Câble', { exact: true }).waitFor()
    assert.deepEqual(await numbered.locator('ul > li').allTextContents(), [
      'Lampe', 'Câble · 3 en stock', 'Pile',
    ])
    const array = page.frameLocator('iframe[title="Liste à laquelle on peut ajouter des piles"]')
    await array.getByRole('button', { name: 'Ajouter une pile' }).click()
    await array.getByRole('listitem').filter({ hasText: 'Pile' }).waitFor()
    const repeated = page.frameLocator('iframe[title="Inventaire construit avec repeat et réordonnable"]')
    await repeated.getByText('1. Lampe', { exact: true }).waitFor()
    await repeated.getByRole('button', { name: 'Inverser l’ordre' }).click()
    await repeated.getByText('1. Câble', { exact: true }).waitFor()
    assert.deepEqual(await repeated.getByRole('listitem').allTextContents(), [
      '1. Câble · Épuisé', '2. Lampe · Stock : 2',
    ])

    await page.goto(base + '/guide/xmodel')
    const cart = page.frameLocator('iframe[title="Panier modifiable via une frame nommée"]')
    await cart.getByRole('button', { name: 'Ajouter une lampe' }).click()
    await cart.getByText('1 lampe dans le panier').waitFor()

    await page.goto(base + '/guide/forms')
    const search = page.frameLocator('iframe[title="Champ de recherche réactif"]')
    await search.getByRole('textbox', { name: 'Recherche' }).fill('Lampe')
    await search.getByText('Recherche : Lampe', { exact: true }).waitFor()
    await page.goto(base + '/guide/styles')
    const badges = page.frameLocator('iframe[title="Deux paragraphes utilisant la même classe Badge"]')
    const badge = badges.getByText('3 en stock')
    assert.equal(await badge.evaluate(el => getComputedStyle(el).backgroundColor), 'rgb(219, 234, 254)')
    const targeted = page.frameLocator('iframe[title="Bouton Enregistrer stylé avec un état au survol"]')
    const save = targeted.getByRole('button', { name: 'Enregistrer' })
    assert.equal(await save.evaluate(el => getComputedStyle(el).backgroundColor), 'rgb(30, 58, 138)')
    await save.hover()
    assert.equal(await save.evaluate(el => getComputedStyle(el).boxShadow), 'rgb(129, 140, 248) 0px 0px 0px 3px')
    const stock = page.frameLocator('iframe[title="État du stock avec changement de classe et de couleur"]')
    await stock.getByRole('button', { name: 'Changer la disponibilité' }).click()
    const soldOut = stock.getByText('Épuisé', { exact: true })
    assert.equal(await soldOut.getAttribute('class'), 'SoldOut')
    assert.equal(await soldOut.evaluate(el => getComputedStyle(el).backgroundColor), 'rgb(254, 226, 226)')

    await page.goto(base + '/guide/expressions')
    const conditions = page.frameLocator('iframe[title="Prix calculé et message selon la disponibilité"]')
    await conditions.getByText('Total : 10 €', { exact: true }).waitFor()
    const toggle = conditions.getByRole('button', { name: 'Changer la disponibilité' })
    const notice = conditions.getByText('Revenez demain pour vérifier le stock.')
    await toggle.click()
    await notice.waitFor()
    await toggle.click()
    await notice.waitFor({ state: 'detached' })
    assert.deepEqual(errors, [])
  } finally {
    await page.close()
  }
})

test('les formulaires valident la saisie et Magic Box applique des styles réactifs', async () => {
  const page = await browser.newPage()
  try {
    await page.goto(base + '/guide/forms')
    const blur = page.frameLocator('iframe[title="Prénom mis à jour à la sortie du champ"]')
    const name = blur.getByRole('textbox', { name: 'Prénom' })
    assert.equal(await name.inputValue(), 'Camille')
    await name.fill('Mialy')
    await blur.getByText('Prénom retenu : Camille', { exact: true }).waitFor()
    await name.press('Tab')
    await blur.getByText('Prénom retenu : Mialy', { exact: true }).waitFor()

    const order = page.frameLocator('iframe[title="Formulaire de livraison avec récapitulatif"]')
    const email = order.getByRole('textbox', { name: 'Adresse e-mail' })
    const confirm = order.getByRole('button', { name: 'Confirmer' })
    await email.fill('adresse-invalide')
    await confirm.click()
    assert.equal(await email.evaluate(input => input.validity.valid), false)
    await order.getByRole('status').getByText('Choisissez vos options de livraison.').waitFor()
    await email.fill('mialy@example.com')
    await order.getByRole('combobox', { name: 'Livraison' }).selectOption('express')
    await order.getByRole('checkbox', { name: 'M’avertir par e-mail' }).check()
    await confirm.click()
    await order.getByRole('status').getByText(
      'Livraison Express pour mialy@example.com · suivi activé.',
    ).waitFor()

    await page.goto(base + '/guide/styles')
    const magic = page.frameLocator('iframe[title="Magic Box avec couleurs et dimensions réactives"]')
    const box = magic.locator('#app > div')
    const styles = () => box.evaluate(node => ({
      color: node.style.backgroundColor,
      width: node.style.width,
      height: node.style.minHeight,
    }))
    assert.deepEqual(await styles(), { color: 'rgb(190, 18, 60)', width: '235px', height: '130px' })
    await magic.getByRole('button', { name: 'Passer au bleu' }).click()
    await magic.getByRole('button', { name: 'Passer au rouge' }).waitFor()
    assert.deepEqual(await styles(), { color: 'rgb(14, 116, 144)', width: '240px', height: '135px' })
  } finally {
    await page.close()
  }
})

test('la référence expose le démontage et les temporisateurs asynchrones', async () => {
  const page = await browser.newPage()
  try {
    await page.goto(base + '/api/')
    const article = page.locator('.vp-doc')
    await article.getByRole('heading', { name: /onunmounted et ondestroy/ }).waitFor()
    const text = await article.innerText()
    for (const name of ['AutoMark.text', 'ctx.$setTimeout', 'ctx.$setInterval', 'classList', 'onmount(element, ctx)', 'onerror(error, ctx)'])
      assert.ok(text.includes(name), name)
    await article.getByRole('link', { name: 'l’exemple de démontage' }).click()
    await page.locator('#onunmounted-et-ondestroy').waitFor()
    await page.locator('#temporisateurs-apres-await').waitFor()
  } finally {
    await page.close()
  }
})

test('le playground JSON conserve le dernier rendu valide', async () => {
  const page = await browser.newPage()
  try {
    await page.goto(base + '/playground/')
    const json = page.frameLocator('iframe[title="Éditeur JSON AutoMark"]')
    await json.getByRole('button', { name: 'Total 0' }).click()
    await json.getByRole('button', { name: 'Total 1' }).waitFor()
    await json.locator('#spec').fill('{"version":1,"data":{},"frames":{"script":"x"}}')
    await json.getByText(/UNKNOWN_TAG/).waitFor()
    await json.getByRole('button', { name: 'Total 1' }).waitFor()
    await json.getByRole('combobox').selectOption({label:'Saisie'})
    await json.getByLabel('Prénom').fill('Lina')
    await json.getByText('Bonjour Lina').waitFor()
  } finally {
    await page.close()
  }
})
