import ReactDOM from 'react-dom/client'
import App from './App'
import './index.css'
import './components/print/print.css'

// StrictMode намеренно не используется: он ломает двойным запуском камеру сканера QR
ReactDOM.createRoot(document.getElementById('root')!).render(<App />)
