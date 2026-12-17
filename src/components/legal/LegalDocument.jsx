import { Link } from 'react-router-dom';
import Alert from '../ui/Alert.jsx';
import { fill } from '../../lib/format';
import { legalCommon, legalDetails, legalDraft, legalNav } from '../../data/legalContent';
import styles from './LegalDocument.module.css';

const text = (value) => fill(value, legalDetails);

/**
 * Renders one policy document from data/legalContent.js: title, contents
 * list, numbered sections and links to the other policies.
 */
export default function LegalDocument({ doc }) {
  const related = legalNav.filter((item) => item.id !== doc.id);

  return (
    <article className={styles.article} aria-labelledby="legal-title">
      <header className={styles.header}>
        <h1 id="legal-title">{doc.title}</h1>
        <p className={styles.updated}>
          {legalCommon.lastUpdatedLabel}: {legalDetails.lastUpdated}
        </p>
      </header>

      {legalDraft ? (
        <Alert variant="info" className={styles.draft}>{legalCommon.draftNotice}</Alert>
      ) : null}

      <p className={styles.intro}>{text(doc.intro)}</p>

      <nav className={styles.contents} aria-labelledby="legal-contents">
        <h2 id="legal-contents" className={styles.contentsHeading}>{legalCommon.contentsLabel}</h2>
        <ol>
          {doc.sections.map((section) => (
            <li key={section.id}>
              <a href={`#${section.id}`}>{section.heading}</a>
            </li>
          ))}
        </ol>
      </nav>

      {doc.sections.map((section, index) => (
        <section key={section.id} id={section.id} className={styles.section} aria-labelledby={`${section.id}-heading`}>
          <h2 id={`${section.id}-heading`}>
            <span className={styles.number}>{index + 1}.</span> {section.heading}
          </h2>
          {section.paragraphs?.map((paragraph) => <p key={paragraph}>{text(paragraph)}</p>)}
          {section.list ? (
            <ul>
              {section.list.map((item) => <li key={item}>{text(item)}</li>)}
            </ul>
          ) : null}
          {section.after?.map((paragraph) => <p key={paragraph}>{text(paragraph)}</p>)}
        </section>
      ))}

      <nav className={styles.related} aria-label={legalCommon.relatedLabel}>
        <h2 className={styles.contentsHeading}>{legalCommon.relatedLabel}</h2>
        <ul>
          {related.map((item) => (
            <li key={item.id}>
              <Link to={item.href}>{item.label}</Link>
            </li>
          ))}
        </ul>
      </nav>
    </article>
  );
}
