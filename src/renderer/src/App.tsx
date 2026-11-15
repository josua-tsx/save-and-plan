import { MainView } from './MainView'
import { SaveView } from './SaveView'
import { SettingsView } from './SettingsView'

function App(): React.JSX.Element {
  const hash = window.location.hash
  if (hash === '#/save') return <SaveView />
  if (hash === '#/settings') return <SettingsView />
  return <MainView />
}

export default App
