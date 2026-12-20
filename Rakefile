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
  touch COMPILED
end

desc "Compile ReScript (when a .res file or rescript.json changed)"
task :compile => COMPILED

desc "Install the Playwright browser (a no-op when it is already there)"
task :browsers => :install do
  sh "pnpm exec playwright install chromium", out: :err
end

# The suite asserts on the build (the sitemap exists only in dist/), so it
# needs one no older than the site. Compiled outputs count through the stamp.
SITE_SOURCES = FileList["src/**/*", "public/**/*", "astro.config.mjs"]
  .exclude("src/**/*.res.mjs") { |f| File.directory?(f) }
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

task :clean do 
  sh "rm -rf node_modules"
end

task :format_src => [:install] do 
  sh "pnpm exec prettier ./src --write"
end

task :format => [:format_src, :format_blogs]

desc "Dev Server"
task :dev => [:install] do 
  sh "pnpm astro dev --host"
end 

desc "Production Build"
task :build => [:install] do
  sh "pnpm res:build"
  sh "pnpm fetch:analytics"
  sh "pnpm astro build"
end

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
