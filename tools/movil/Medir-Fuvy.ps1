<# Tres pasadas horizontales o cuatro con scroll vertical en la app de pruebas. Ningun fichero, captura ni dato de cuenta.
   El unico comando del telefono es dumpsys de la Activity de Fuvy .debug.
   Dejar abierta la app con datos inventados. Ver tools/movil/README.md. #>
[CmdletBinding()]
param(
    [ValidateSet('comparar','cruce','sin','con','pasivo','mixto','mixto-sin','mixto-pasivo','mixto-pasivo-sin','leer','parar','borrar')]
    [string] $Accion = 'comparar',
    [string] $Adb = "$env:LOCALAPPDATA\Android\Sdk\platform-tools\adb.exe"
)
$ErrorActionPreference = 'Stop'
if (-not (Test-Path -LiteralPath $Adb -PathType Leaf)) {
    $Adb = (Get-Command -Name adb.exe -CommandType Application -ErrorAction Stop).Source
}
function Invoke-FuvyMedicion([string] $Orden) {
    $actividad = 'com.micartera.app.debug/com.micartera.app.MainActivity'
    $respuesta = @(& $Adb -d shell dumpsys activity $actividad fuvy-fps $Orden |
        ForEach-Object { if ($_ -match '^\s*(FUVY .+?)\s*$') { $Matches[1] } })
    if ($LASTEXITCODE -ne 0 -or $respuesta.Count -eq 0) {
        throw 'Comprueba el cable, un unico dispositivo USB autorizado y Fuvy .debug abierta en primer plano.'
    }
    $respuesta
}
# El segundo cero y el ultimo pueden estar incompletos. Comparar solo segundos
# con movimiento y dejar visibles tanto los huecos como las filas originales.
function Get-FuvyTramo([string[]] $Filas, [int] $Desde, [int] $Hasta) {
    $moviendo = @($Filas | Where-Object { $_ -match '^FUVY \d+ \d+ [1-9]\d* ' -and
        [int]($_ -split ' ')[1] -ge $Desde -and [int]($_ -split ' ')[1] -le $Hasta })
    $n = $moviendo.Count
    if ($n -lt 3) {
        return "Segundos $Desde a $Hasta. Solo $n con movimiento. Repite la pasada sin pausas."
    }
    $linea = "Segundos $Desde a $Hasta. Medianas de $n s con movimiento."
    $nombres = $Filas[1] -split ' '
    foreach ($k in 3,4,5,6,7,10,11,13,18,19,21,22,23,24,25,26,27,28,29,30,31) {
        if ($k -ge $nombres.Count) { continue }
        $serie = @($moviendo | ForEach-Object { [int]($_ -split ' ')[$k] } |
            Where-Object { $_ -ge 0 } | Sort-Object)
        if ($serie.Count) {
            $mitad = $serie.Count / 2
            $mediana = ($serie[[Math]::Floor($mitad)] + $serie[[Math]::Ceiling($mitad)-1]) / 2
            $linea += " $($nombres[$k])=$mediana"
        }
    }
    return $linea
}
# Senalar una pauta regular en la ventana aunque el comienzo caiga entre los
# dos tramos de medianas. No atribuye el limite al panel ni a un componente.
function Get-FuvyCadencia([string[]] $Filas) {
    $antes = 0
    $utiles = 0
    $previo = -2
    foreach ($fila in $Filas) {
        if ($fila -notmatch '^FUVY [0-9]+ ') { continue }
        $v = $fila -split ' '
        $s = [int]$v[1]
        $win = [int]$v[11]
        if ($s -lt 1 -or $s -gt 22 -or [int]$v[3] -le 0 -or [int]$v[12] -ne 0) { continue }
        $utiles++
        if ($win -ge 75) { $antes++ }
        if ($win -lt 27 -or $win -gt 33 -or [int]$v[21] -lt 0.8*$win) { continue }
        if ($s -eq $previo + 1) {
            $detalle = if ($antes -ge 3) { 'Se midio antes un ritmo alto.' } else { 'Sin ritmo alto previo confirmado.' }
            return "Ventana cerca de 30 fps regulares en los segundos $previo y $s. $detalle"
        }
        $previo = $s
    }
    if ($utiles -lt 3) { return 'Pocos segundos con movimiento y sin avisos perdidos para comparar.' }
    return "Sin dos segundos seguidos cerca de 30 fps regulares en la ventana. Segundos utilizables $utiles."
}
if ($Accion -in 'leer','parar','borrar') {
    Invoke-FuvyMedicion $Accion
    return
}
$modos = switch ($Accion) {
    'comparar' { 'sin','con','pasivo' }
    'cruce' { 'mixto-pasivo-sin','mixto-pasivo','mixto','mixto-sin' }
    default { $Accion }
}
$resumen = @()
$ritmos = @()
foreach ($modo in $modos) {
    if ($modo -like 'mixto*') {
        Write-Host "En 4 s empieza la pasada $modo. Alterna Inicio y Gastos hasta el aviso de bajar."
    } else {
        Write-Host "En 4 s empieza la pasada $modo. Empieza en Inicio y desliza 3 veces a cada lado sin parar."
    }
    Start-Sleep -Seconds 4
    $cabecera = @(Invoke-FuvyMedicion $modo)
    if ($cabecera.Count -ne 1 -or $cabecera[0] -notmatch "^FUVY $modo midiendo 24 s ") {
        throw "No arranco la medicion. $cabecera"
    }
    Write-Host 'Ya. Mantener el ritmo durante 24 segundos.'
    if ($modo -like 'mixto*') {
        Start-Sleep -Seconds 13
        Write-Host 'En Gastos, lanza la lista hacia arriba y hacia abajo. Enseguida vuelve a pasar a Inicio y Gastos.'
        Start-Sleep -Seconds 11
    } else {
        Start-Sleep -Seconds 24
    }
    Write-Host 'Fin. Deja de deslizar y vuelve a Inicio.'
    Start-Sleep -Seconds 2
    $salida = @(Invoke-FuvyMedicion leer)
    $salida
    if ($salida[0] -notmatch "^FUVY $modo segundos=24 " -or $salida.Count -ne 26) {
        throw 'Muestra incompleta. Manten la app en primer plano durante la prueba.'
    }
    if ($salida[0] -notmatch ' carril=1 ' -or $salida[0] -notmatch ' ventana=1 ') {
        throw 'No se pudo verificar el carrusel nuevo o la lectura de la ventana. Comprueba el APK y la WebView.'
    }
    if (-not ($salida -match '^FUVY \d+ \d+ [1-9]\d* ')) {
        throw 'No se detecto movimiento. Repite deslizando sobre el contenido de las pestanas.'
    }
    # La guia de bienvenida tambien recibe toques mientras tapa el carrusel.
    if (-not ($salida | Where-Object { $_ -match '^FUVY \d+ ' -and [int]($_ -split ' ')[19] -gt 0 })) {
        throw 'El carrusel no se movio. Cierra la guia con Ahora no o Saltar y desliza sobre las paginas.'
    }
    if ($modo -like 'mixto*' -and -not ($salida | Where-Object {
        $_ -match '^FUVY 1[2-9] ' -and [int]($_ -split ' ')[25] -ge 5
    })) {
        throw 'Falta el recorrido vertical. Al aviso de bajar, desliza en Gastos de abajo arriba y de vuelta.'
    }
    # Juntar las lineas al final para que las primeras no se pierdan
    # entre las filas de contadores. El modo pasivo carece de pulso y rAF.
    $resumen += "$modo. " + (Get-FuvyTramo $salida 3 12)
    $resumen += "$modo. " + (Get-FuvyTramo $salida 16 22)
    $ritmos += "$modo. " + (Get-FuvyCadencia $salida)
}
foreach ($linea in $resumen + $ritmos) { Write-Host $linea }
