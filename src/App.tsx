import { CenteredPanel } from './components/CenteredPanel'
import { Logo } from './components/Logo'
import { useCardDataBootstrap } from './hooks/useCardDataBootstrap'
import { CardListScreen } from './screens/CardListScreen'
import { LoadingErrorScreen, LoadingScreen } from './screens/LoadingScreen'
import { PasswordScreen } from './screens/PasswordScreen'

function App() {
  const { state, submitPassword, retry, useLocalData } = useCardDataBootstrap()

  switch (state.phase) {
    case 'checking':
      return (
        <CenteredPanel>
          <div className="flex flex-col items-center">
            <Logo />
          </div>
        </CenteredPanel>
      )
    case 'password':
      return (
        <PasswordScreen
          reason={state.reason}
          passwordError={state.passwordError}
          onSubmit={submitPassword}
        />
      )
    case 'loading':
      return <LoadingScreen progress={state.progress} />
    case 'error':
      return (
        <LoadingErrorScreen
          message={state.message}
          canUsePrevious={state.canUsePrevious}
          onRetry={retry}
          onUsePrevious={useLocalData}
        />
      )
    case 'ready':
      return <CardListScreen />
  }
}

export default App
