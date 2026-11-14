import { SaveView } from './SaveView'

function App(): React.JSX.Element {
  if (window.location.hash === '#/save') return <SaveView />
  return <h1>Save and Plan</h1>
}

export default App
