$exclude = @("node_modules", ".git", "playwright-report", "test-results", "artifacts", "dist", "coverage")

function Show-Tree {
    param(
        [string]$Path,
        [string]$Prefix = ""
    )

    $items = Get-ChildItem -LiteralPath $Path -Force |
        Where-Object { $_.Name -notin $exclude } |
        Sort-Object @{Expression = { -not $_.PSIsContainer }}, Name

    foreach ($item in $items) {
        "$Prefix|-- $($item.Name)"

        if ($item.PSIsContainer) {
            Show-Tree -Path $item.FullName -Prefix "$Prefix|   "
        }
    }
}

$output = @("PRGI AUTOMATION PLATFORM")
$output += Show-Tree -Path (Get-Location).Path

$output | Tee-Object -FilePath "project-architecture.txt"