import { MainView } from './MainView'
import { SaveView } from './SaveView'

function App(): React.JSX.Element {
  return window.location.hash === '#/save' ? <SaveView /> : <MainView />
}

export default App
