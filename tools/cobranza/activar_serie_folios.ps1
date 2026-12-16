[CmdletBinding(SupportsShouldProcess)]
param(
    [Parameter(Mandatory)] [ValidatePattern('^[A-Z0-9]{1,12}-$')] [string]$Prefijo,
    [Parameter(Mandatory)] [ValidateRange(1,2147483647)] [int]$ConsecutivoInicial,
    [Parameter(Mandatory)] [datetime]$FechaEfectiva,
    [switch]$Aplicar
)

$ErrorActionPreference = 'Stop'
if (-not $Aplicar) {
    Write-Output 'Modo de preparación. No se aplicará ninguna modificación.'
    Write-Output ("Serie propuesta: {0}{1}; primer folio: {0}{1}; fecha efectiva: {2:yyyy-MM-dd HH:mm zzz}" -f $Prefijo, $ConsecutivoInicial, $FechaEfectiva)
    Write-Output 'Falta la confirmación de fecha efectiva y la validación operacional previa.'
    exit 0
}

throw 'La activación requiere una implementación de backend y una ventana autorizada. Este script no ejecuta escrituras por sí solo.'
