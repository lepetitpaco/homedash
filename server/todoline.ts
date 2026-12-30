/** Une ligne « À faire » de la cloche : le même type des deux côtés (la page l'importe, types seulement). */
export type TodoLine = {
  /** Stable tant que la chose existe (`type:adresse`). */
  id: string
  /** Change quand l'état change (nouveau commit, nouveau run en échec…) : une ligne ignorée revient alors. */
  state: string
  kind: string
  level: 'ok' | 'bad' | 'warn' | 'info'
  source: 'github' | 'local' | 'basecamp' | 'trello'
  repo: string
  title: string
  body: string
  url: string
  account?: string
}
