import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import Navbar from '../components/home/Navbar.jsx';
import Footer from '../components/home/Footer.jsx';
import LegalDocument from '../components/legal/LegalDocument.jsx';

export default function Legal({ doc }) {
  const { hash } = useLocation();

  useEffect(() => {
    const previousTitle = document.title;
    document.title = `${doc.title} - TruTrade`;
    return () => {
      document.title = previousTitle;
    };
  }, [doc]);

  useEffect(() => {
    if (!hash) window.scrollTo(0, 0);
  }, [doc, hash]);

  return (
    <>
      <Navbar />
      <main>
        <LegalDocument doc={doc} />
      </main>
      <Footer />
    </>
  );
}
