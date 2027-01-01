# Every rake task installs the git hooks, so a fresh clone is guarded the first
# time it runs anything. The pre-push hook sends pushes to main through rake ship.
system("git config core.hooksPath .githooks") if File.exist?(".git")

task :default do 
  sh "rake -T"
end 

# What each task needs is declared, and rake decides what is up to date from
# file timestamps. Build steps send their output to stderr, so a task whose
# stdout is a report (rake traffic) stays clean even when it compiles first.

# pnpm rewrites this file on every install.
NODE_MODULES = "node_modules/.modules.yaml"
file NODE_MODULES => ["package.json", "pnpm-lock.yaml"] do
  sh "pnpm install", out: :err
end

desc "Install dependencies (when package.json or the lockfile changed)"
task :install => NODE_MODULES

# ReScript compiles the whole project and rewrites only the outputs whose
# module changed, so no output's timestamp says "compiled". The stamp does:
# rake decides whether to compile, the compiler decides what.
RES_SOURCES = FileList["src/**/*.res"]
COMPILED = "lib/rake-compile.stamp"
file COMPILED => [NODE_MODULES, "rescript.json", *RES_SOURCES] do
  sh "pnpm rescript", out: :err
  touch COMPILED, verbose: false # its echo would go to stdout
end

desc "Compile ReScript (when a .res file or rescript.json changed)"
task :compile => COMPILED

desc "Install the Playwright browser (a no-op when it is already there)"
task :browsers => :install do
  sh "pnpm exec playwright install chromium", out: :err
end

# Generated, committed assets (their file tasks are below).
FAVICONS = [16, 32, 48, 96, 180, 192, 256, 512].map { |px| "src/assets/favicon-nt-#{px}.png" }
SILHOUETTE = "src/assets/profile-silhouette.svg"

# The suite asserts on the build (the sitemap exists only in dist/), so it
# needs one no older than the site. Compiled outputs count through the stamp.
# The generated assets are left out: as prerequisites rake would redraw them,
# and a redrawn PNG has new bytes. Their sources, in src/, still count. The
# drafts count too: they are built into /drafts/<slug>/.
SITE_SOURCES = FileList["src/**/*", "public/**/*", "drafts/**/*", "astro.config.mjs"]
  .exclude("src/**/*.res.mjs", *FAVICONS, SILHOUETTE) { |f| File.directory?(f) }
DIST = "dist/index.html"
file DIST => [COMPILED, *SITE_SOURCES] do
  sh "pnpm astro build", out: :err
end

# The suite runs on its own port with a fresh dev server every time (a port
# set by TEST_PORT is never reused; see playwright.config.ts), so it cannot
# collide with `rake dev` on 4321 or ship's run on 4331.
def playwright_test_command(args, env = ENV)
  [{ "TEST_PORT" => env.fetch("TEST_PORT", "4332") }, "pnpm", "exec", "playwright", "test", "--reporter=list", *args]
end

desc "Run the suite on port 4332 (one spec, flags: rake \"test[tests/unit/x.spec.ts,--update-snapshots]\")"
task :test => [:browsers, :compile, DIST] do |_t, args|
  sh(*playwright_test_command(args.extras))
end

# The live check of quote sources: every source link's text fragment, looked
# for in the source page it points to. It fetches every source, so it runs
# only when asked, from its own config; rake test (and so rake ship) leaves
# tests/sources out. It reads the built posts in dist/.
def sources_command(args)
  ["pnpm", "exec", "playwright", "test", "--config", "playwright.sources.config.ts", *args]
end

desc "Check every quote's source link finds its passage on the live source page (rake \"sources[--reporter=line]\")"
task :sources => [:browsers, :compile, DIST] do |_t, args|
  sh(*sources_command(args.extras))
end

task :clean do 
  sh "rm -rf node_modules"
end

task :format_src => [:install] do 
  sh "pnpm exec prettier ./src --write"
end

task :format => [:format_src, :format_blogs]

desc "Make a fresh clone fully working: dependencies, ReScript, browser, push guard"
task :setup => [:install, :compile, :browsers] do
  sh "git config core.hooksPath .githooks"
end

desc "Dev server on 4321"
task :dev => :compile do
  sh "pnpm astro dev --host"
end

# The smoke tests run against the deployed site (SMOKE_URL overrides it),
# from their own config. CI runs plain `rake smoke` after every deploy and on
# the daily cron, so the one that submits the live consultation form is
# opt-in: `rake "smoke[form]"` runs it alone (SMOKE_FORM=1).
def smoke_command(args, env = ENV)
  url = env.fetch("SMOKE_URL", "https://nathantranquilla.me")
  config = ["pnpm", "exec", "playwright", "test", "--config", "playwright.smoke.config.ts"]
  if args.first == "form"
    [{ "PLAYWRIGHT_SMOKE_URL" => url, "SMOKE_FORM" => "1" }, *config, "tests/smoke/consultation.spec.ts", *args.drop(1)]
  else
    [{ "PLAYWRIGHT_SMOKE_URL" => url }, *config, *args]
  end
end

desc "Smoke test the deployed site (rake \"smoke[form]\": submit the live consultation form; SMOKE_URL overrides)"
task :smoke => :browsers do |_t, args|
  sh(*smoke_command(args.extras))
end

desc "Fetch post view counts from GA4 into public/data (empty without credentials)"
task :fetch_analytics => :compile do
  sh "node src/scripts/FetchAnalytics.res.mjs"
end

desc "Production build into dist/"
task :build => [:compile, :fetch_analytics] do
  sh "pnpm astro build"
end

# rake echoes its commands to stderr, so stdout is the report alone and can
# be redirected to a file, as the traffic-report workflow does.
def traffic_command(days, csv)
  ["node", "src/scripts/TrafficSources.res.mjs", days, csv && "--csv"].compact
end

desc "Traffic sources for blog posts (rake \"traffic[30]\", CSV: rake \"traffic[365,csv]\"; default 90 days)"
task :traffic, [:days, :csv] => :compile do |_t, args|
  sh(*traffic_command(args[:days], args[:csv]))
end

desc "Write reports/analytics.json for the dev-only /analytics page"
task :analytics_report => :compile do
  sh "node src/scripts/AnalyticsReport.res.mjs"
end

desc "Register the site's GA4 event parameters as custom dimensions (needs credentials: run the ga4-dimensions workflow)"
task :ga4_dimensions => :compile do
  sh "node src/scripts/RegisterGa4Dimensions.res.mjs"
end

# Generated assets, committed. Each is redrawn when its source or its
# script changed. The scripts exist once the compile has run.
FAVICON_SCRIPT = "src/scripts/FaviconNt.res.mjs"
SILHOUETTE_SCRIPT = "src/scripts/AvatarSilhouette.res.mjs"
file FAVICON_SCRIPT => COMPILED
file SILHOUETTE_SCRIPT => COMPILED

FAVICONS.each do |png|
  file png => ["src/assets/nt-mark.ts", FAVICON_SCRIPT] do
    sh "node #{FAVICON_SCRIPT}"
  end
end

desc "Redraw the favicon PNGs from the mark in src/assets/nt-mark.ts"
task :favicons => FAVICONS

file SILHOUETTE => ["src/assets/Profile.webp", SILHOUETTE_SCRIPT] do
  sh "node #{SILHOUETTE_SCRIPT}"
end

desc "Redraw the profile silhouette SVG from src/assets/Profile.webp"
task :silhouette => SILHOUETTE

task :format_blogs do
  puts "Formatting blog markdown files to 100-character line limits..."
  
  Dir.glob('src/pages/blogs/*.md').each do |file|
    puts "Processing: #{file}"
    
    # Read the file content
    content = File.read(file)
    
    # Split into lines and process each line
    formatted_lines = []
    in_frontmatter = false
    frontmatter_count = 0
    in_code_block = false
    
    content.lines.each do |line|
      # Track frontmatter boundaries
      if line.strip == '---'
        frontmatter_count += 1
        in_frontmatter = frontmatter_count == 1
        formatted_lines << line
        next
      end
      
      # Skip formatting for frontmatter
      if in_frontmatter
        formatted_lines << line
        next
      end
      
      # Track code blocks
      if line.strip.start_with?('```')
        in_code_block = !in_code_block
        formatted_lines << line
        next
      end
      
      # Skip formatting for code blocks
      if in_code_block
        formatted_lines << line
        next
      end
      
      # Skip formatting for headers, empty lines, and lines that start with special chars
      if line.strip.empty? || line.match(/^#+\s/) || line.match(/^[-*]\s/) || line.match(/^\s*$/)
        formatted_lines << line
        next
      end
      
      # Format line to 100 characters
      if line.length > 100
        # Remove existing newline
        line = line.chomp
        
        # Split into words
        words = line.split(' ')
        current_line = ''
        
        words.each do |word|
          # If adding this word would exceed 100 chars, start a new line
          if (current_line + ' ' + word).length > 100 && !current_line.empty?
            formatted_lines << current_line + "\n"
            current_line = word
          else
            if current_line.empty?
              current_line = word
            else
              current_line += ' ' + word
            end
          end
        end
        
        # Add the remaining line
        formatted_lines << current_line + "\n" unless current_line.empty?
      else
        formatted_lines << line
      end
    end
    
    # Write the formatted content back to the file
    File.write(file, formatted_lines.join)
  end
  
  puts "Blog formatting complete!"
end 

desc "Ship: test the exact commit in a clean worktree, push it, wait for its deploy (DRY=1: test only)"
task :ship do
  # Under flox so node, pnpm and ruby match CI. See src/scripts/Ship.res.
  sh "flox activate -- node src/scripts/Ship.res.mjs"
end
