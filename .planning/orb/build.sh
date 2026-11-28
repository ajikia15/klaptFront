# Rebuilds the orb board page (kaido-orb.html) from board.ts, variants.ts and template.html.
set -e; cd "$(dirname "$0")"
../../node_modules/.bin/esbuild board.ts --bundle --format=iife --minify --target=es2020 --outfile=board.js --log-level=warning
python3 -c "
t=open('template.html').read(); j=open('board.js').read().replace('</script','<\\\\/script')
open('kaido-orb.html','w').write(t.replace('/*JS*/', j))"
rm board.js
