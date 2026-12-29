require 'yaml'

def check_front_matter(file)
  return unless file.gets&.rstrip == '---'

  yaml = "---\n" # Keep the parser's line numbers aligned with the Markdown file.
  file.each_line do |line|
    if %w[--- ...].include?(line.rstrip)
      YAML.parse_stream(yaml)
      return
    end
    yaml << line
  end
  [1, 'Missing closing --- for YAML front matter']
rescue Psych::SyntaxError => error
  [error.line, error.problem]
end

paths = STDIN.read.split("\0")
failed = false
paths.each do |path|
  line, message = File.open(path, 'r:bom|utf-8') { |file| check_front_matter(file) }
  next unless message

  failed = true
  if ENV['GITHUB_ACTIONS']
    path = path.gsub(/[%:,\r\n]/) { |char| '%%%02X' % char.ord }
    puts "::error file=#{path},line=#{line}::#{message}"
  else
    warn "#{path}:#{line}: #{message}"
  end
end
exit 1 if failed
puts "Checked YAML front matter in #{paths.size} Markdown files."
