import 'd3-transition';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { captureReferralAndUtmFromUrl } from './utils/growthFunnel';

captureReferralAndUtmFromUrl();

createRoot(document.getElementById('root')!).render(<App />);
