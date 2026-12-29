# corre.sh medida|guarda|nueva [freno] [traza] [minutos] : lo de la causa 397 en un equipo de la nube. Todo con datos inventados.
set -u; R=$PWD; C=$R/causa; V=${VDIR:-$R/../v}; N=$(cat $C/sha-nuevo); FIN=$(( $(date +%s) + ${4:-16}*60 )); export M_OUT=$R/m.jsonl
declare -A SHA=([394]=67f638865a5cbdd5ce646152a7aaae31f884d59b [397]=b7b5a891f97d68b1dc1df9f6a5a1b19ef4c48b79 [nueva]=$N)
saca(){ mkdir -p $V/$1; git archive ${SHA[$2]} public e2e scripts src/shell.html package.json playwright.config.mjs | tar -x -C $V/$1; [ -e $V/$1/node_modules ] || ln -s $R/node_modules $V/$1/node_modules; cp $C/medida.spec.mjs $C/guarda.spec.mjs $V/$1/e2e/; }
pw(){ local v=$1; shift; (cd $V/$v; npx playwright test --retries=0 --reporter=line "$@" 2>&1); }
corta(){ grep -aE "^ +[0-9]+ (passed|failed|flaky|skipped)|Error:|^ +[0-9]+\) " | sort | uniq -c | sort -rn | head -${1:-8}; }
case $1 in
medida)
  saca 394 394; saca 397 397; saca sin45 397; python3 $C/sin45.py $V || exit 1
  r=0; while [ $(date +%s) -lt $FIN ]; do r=$((r+1)); o="394 397 sin45"; [ $((r%2)) = 0 ] && o="sin45 397 394"
    for s in ligera no; do for v in $o; do M_V=$v M_RATE=${2:-1} M_SONDA=$s M_N=${M_N:-24} M_TRAZA=${3:-} pw $v e2e/medida.spec.mjs --workers=${W:-4} ${3:+--trace on} | corta 3 | sed "s/^/$v $s r$r /"; done; done; [ "${UNA:-}" ] && break; done
  python3 $C/resume.py $M_OUT; sed 's/^/MED /' $M_OUT;;
guarda)
  saca 394 394; saca 397 397
  for p in 394:394 397:397 394b:394 397b:397; do G_OUT=$R/g-${p%%:*}.jsonl M_V=$p pw ${p#*:} e2e/guarda.spec.mjs --workers=${W:-2} | corta 12 | sed "s/^/$p /"; done
  for q in "394 394b" "397 397b" "394 397"; do set -- $q; echo "=== $1 contra $2"; python3 $C/compara.py g-$1.jsonl g-$2.jsonl; done;;
nueva)
  saca nueva nueva; saca vieja 397; E=e2e/modo-inicial.spec.mjs; n=${M_N:-20}
  git diff --stat ${SHA[397]} $N; echo "=== la nueva, $n seguidas, de una en una"; pw nueva $E -g "con sus gastos" --repeat-each=$n --workers=1 | corta
  echo "=== el fichero entero nuevo, $n veces, 4 a la vez"; pw nueva $E --repeat-each=$n --workers=4 | corta
  echo "=== la nueva con traza"; pw nueva $E -g "REAL" --repeat-each=$n --workers=4 --trace on | corta
  for k in 1 2 3; do for v in vieja nueva; do echo "=== $v, 5x$n, 4 a la vez, pasada $k"; pw $v $E -g "con sus gastos" --repeat-each=$((n*5)) --workers=4 | corta 4; done; [ "${UNA:-}" ] && break; done
  for m in 1 2 3 4; do saca mut$m nueva; python3 $C/muta.py $V/mut$m/public/index.html $m || exit 1; echo "=== mutacion $m: tienen que salir 2 rojas"; pw mut$m $E -g "REAL" --workers=1 | corta; done;;
esac
