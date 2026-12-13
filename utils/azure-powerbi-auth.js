/**
 * Standalone Microsoft Entra ID (Azure AD) & Power BI Workspace Helper
 *
 * Acquires service-principal bearer tokens via the OAuth 2.0 client_credentials
 * grant for the Power BI REST API and resolves a workspace GUID from either
 * a raw GUID, a workspace name, or a `powerbi://` XMLA endpoint URI.
 *
 * Zero external dependencies (uses global `fetch` and `URLSearchParams`).
 */

/**
 * Read Entra ID + Power BI configuration from environment variables.
 * Returns null fields for missing values so callers can validate explicitly.
 */
export function getAzurePowerBIConfig(env = process.env) {
  return {
    tenantId: env.AZURE_TENANT_ID || null,
    clientId: env.AZURE_CLIENT_ID || null,
    clientSecret: env.AZURE_CLIENT_SECRET || null,
    xmlaEndpoint: env.PBI_XMLA_ENDPOINT || null,
  }
}

/**
 * Acquire an Entra ID bearer token for the Power BI REST API using client credentials.
 *
 * @param {string} tenantId
 * @param {string} clientId
 * @param {string} clientSecret
 * @returns {Promise<string>} Bearer access token
 */
export async function getEntraPowerBIToken(tenantId, clientId, clientSecret) {
  const tokenUrl = `https://login.microsoftonline.com/${encodeURIComponent(tenantId)}/oauth2/v2.0/token`

  const params = new URLSearchParams()
  params.append('grant_type', 'client_credentials')
  params.append('client_id', clientId)
  params.append('client_secret', clientSecret)
  params.append('scope', 'https://analysis.windows.net/powerbi/api/.default')

  const resp = await fetch(tokenUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: params.toString(),
  })

  const data = await resp.json()

  if (!resp.ok || !data.access_token) {
    throw new Error(`Entra ID auth failed: ${data.error_description || data.error || resp.status}`)
  }

  return data.access_token
}

/**
 * Resolve a Power BI workspace GUID from:
 * - A raw workspace GUID
 * - A `powerbi://api.powerbi.com/v1.0/myorg/<WorkspaceName>` XMLA URI
 * - A workspace display name
 *
 * @param {string} token - Entra ID bearer token
 * @param {string} target - XMLA URI, GUID, or workspace name
 * @returns {Promise<string>} Workspace GUID
 */
export async function resolvePowerBIWorkspaceId(token, target) {
  const guidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
  if (guidRegex.test(target)) {
    return target
  }

  let workspaceName = target
  const match = target.match(/\/myorg\/(.+?)(?:\/|$)/)
  if (match) {
    workspaceName = decodeURIComponent(match[1])
  }

  const resp = await fetch('https://api.powerbi.com/v1.0/myorg/groups', {
    headers: { Authorization: `Bearer ${token}` },
  })

  if (!resp.ok) {
    throw new Error(`Failed to list Power BI workspaces: HTTP ${resp.status}`)
  }

  const { value: groups = [] } = await resp.json()
  const ws = groups.find((g) => g.name === workspaceName || g.id === workspaceName)

  if (!ws) {
    throw new Error(`Power BI workspace "${workspaceName}" not found.`)
  }

  return ws.id
}
