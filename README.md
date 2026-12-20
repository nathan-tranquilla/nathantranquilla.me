# nathantranquilla.me

Personal blog and website for Nathan Tranquilla.

## Quickstart

### Using Flox (Recommended)

```sh
# Install flox (if not already installed)
curl -L https://install.flox.dev | sh

# Activate the development environment
flox activate

# One command makes a fresh clone fully working: dependencies, ReScript,
# the Playwright browser and the push guard
rake setup

# Start development server
rake dev
```

## Rake Tasks

Rake is the only way to run the project; `package.json` holds dependencies
only. Each task builds what it needs first and skips what is up to date.

```sh
# Show available tasks
rake

rake test                                  # the suite, on port 4332
rake "test[tests/unit/hero.spec.ts]"       # one spec (Playwright flags work too)
rake build                                 # production build into dist/
rake ship                                  # test, push and deploy main
```
