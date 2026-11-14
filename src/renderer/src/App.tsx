import { LibraryView } from './LibraryView'
import { SaveView } from './SaveView'

function App(): React.JSX.Element {
  return window.location.hash === '#/save' ? <SaveView /> : <LibraryView />
}

export default App
