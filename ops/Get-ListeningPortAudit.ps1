<#
.SYNOPSIS
    Audits listening TCP ports on Windows and maps each socket to its owning process and risk tier.

.DESCRIPTION
    Standalone read-only diagnostic script. Classifies listening TCP ports against
    common exposure tiers (CRITICAL / HIGH / MEDIUM / LOW) and resolves owning
    process metadata (name, executable path, working set MB).

.EXAMPLE
    .\Get-ListeningPortAudit.ps1 -HighRiskOnly
    .\Get-ListeningPortAudit.ps1 -AsJson
#>

[CmdletBinding()]
param (
    [switch]$HighRiskOnly,
    [switch]$AsJson
)

function Get-PortRiskInfo {
    param([int]$Port)

    $known = @{
        22   = @{ Risk = 'CRITICAL'; Description = 'SSH - Remote Shell Access' }
        3389 = @{ Risk = 'CRITICAL'; Description = 'RDP - Remote Desktop' }
        135  = @{ Risk = 'HIGH';     Description = 'RPC - Windows Services' }
        445  = @{ Risk = 'HIGH';     Description = 'SMB - File Sharing' }
        80   = @{ Risk = 'MEDIUM';   Description = 'HTTP - Web Server' }
        443  = @{ Risk = 'MEDIUM';   Description = 'HTTPS - Web Server' }
        8443 = @{ Risk = 'MEDIUM';   Description = 'HTTPS Alt - Admin Interface' }
    }

    if ($known.ContainsKey($Port)) {
        return @{
            Risk        = $known[$Port].Risk
            Description = $known[$Port].Description
            IsHighRisk  = $true
        }
    }

    return @{
        Risk        = 'LOW'
        Description = 'Standard / Local Service Port'
        IsHighRisk  = $false
    }
}

$results = @()
$lines = netstat -ano | Select-String 'LISTENING'

foreach ($matchLine in $lines) {
    $line = $matchLine.ToString()
    if ($line -match '\s+TCP\s+([^\s]+):(\d+)\s+[^\s]+\s+LISTENING\s+(\d+)') {
        $localAddress = $matches[1]
        $port = [int]$matches[2]
        $pidVal = [int]$matches[3]
        $risk = Get-PortRiskInfo -Port $port

        if ($HighRiskOnly -and -not $risk.IsHighRisk) {
            continue
        }

        $proc = Get-Process -Id $pidVal -ErrorAction SilentlyContinue
        $results += [PSCustomObject]@{
            LocalAddress = $localAddress
            Port         = $port
            Risk         = $risk.Risk
            Description  = $risk.Description
            PID          = $pidVal
            ProcessName  = if ($proc) { $proc.ProcessName } else { 'Unknown' }
            MemoryMB     = if ($proc) { [math]::Round($proc.WorkingSet64 / 1MB, 2) } else { 0 }
        }
    }
}

if ($AsJson) {
    $results | ConvertTo-Json -Depth 4
} else {
    $results | Sort-Object Port | Format-Table -AutoSize
}
