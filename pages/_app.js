import { RESPONSIVE_CSS } from '../lib/responsive';

export default function App({ Component, pageProps }) {
  return <>
    <Component {...pageProps} />
    <style dangerouslySetInnerHTML={{ __html: RESPONSIVE_CSS }} />
  </>;
}
