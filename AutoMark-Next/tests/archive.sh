set -eu
# Keep the deliverable portable. Browser binaries and installed packages are machine-specific.
zip -q -r AutoMark-Next.zip LICENSE README.md src dist tests reports package.json package-lock.json env.sh build.mjs build-global.mjs benchmark prototype example logo res .gitignore -x 'tests/reference/*' 'benchmark/.generated/*' 'benchmark/*.md'
unzip -tq AutoMark-Next.zip
