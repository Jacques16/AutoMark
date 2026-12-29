const field = document.querySelector("#spec");
const menu = document.querySelector("#recipe");
const feedback = document.querySelector("#feedback");
const examples = JSON.parse(AutoMark.promptGuide()).examples;
const recipes = [
  examples[2],
  examples[1],
  examples[3],
  {
    version: 1,
    data: { name: "" },
    frames: {
      input: {
        placeholder: "Votre prénom",
        "aria-label": "Prénom",
        value: "{{name}}",
        oninput: { set: { name: "{{$event.value}}" } },
      },
      p: "Bonjour {{name}}",
    },
  },
];
const view = AutoMark.json(recipes[0], { el: "#preview" });
const preview = document.querySelector("#preview");
preview.addEventListener(
  "click",
  (event) => {
    if (event.target.closest("a")) event.preventDefault();
  },
  true,
);
function render() {
  const { errors } = view.update(field.value);
  field.setAttribute("aria-invalid", String(!!errors.length));
  feedback.classList.toggle("invalid", !!errors.length);
  feedback.textContent = errors.length
    ? errors
        .map((e) => (e.path || "/") + " · " + e.code + " — " + e.hint)
        .join("\n") + " · Dernier aperçu valide conservé."
    : "JSON valide";
}
let timer;
function selectRecipe() {
  clearTimeout(timer);
  field.value = JSON.stringify(recipes[menu.selectedIndex], null, 2);
  render();
}
field.addEventListener("input", () => {
  clearTimeout(timer);
  timer = setTimeout(render, 180);
});
menu.addEventListener("change", selectRecipe);
selectRecipe();
