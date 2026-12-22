import { RESPONSIVE_CSS } from '../lib/responsive';
import { THEME_CSS } from '../lib/theme';

export default function App({ Component, pageProps }) {
  return <>
    <Component {...pageProps} />
    <style dangerouslySetInnerHTML={{ __html: RESPONSIVE_CSS }} />
    <style dangerouslySetInnerHTML={{ __html: THEME_CSS }} />
  </>;
}
