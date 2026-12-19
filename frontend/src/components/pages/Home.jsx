import React from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';

import Footer from '../Footer';
import { useSiteSettings } from '../../lib/siteSettings';
import { mergeLandingButtons } from '../../lib/landingButtons';

/* Small ornamental divider below headings */
const OrnamentalDivider = () => (
  <div className="flex items-center justify-center mt-3 gap-1.5 opacity-50">
    <div className="w-8 h-[1px] bg-black" />
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path
        d="M8 2 C10 5, 14 6, 14 8 C14 10, 10 11, 8 14 C6 11, 2 10, 2 8 C2 6, 6 5, 8 2Z"
        fill="#000000"
      />
    </svg>
    <div className="w-8 h-[1px] bg-black" />
  </div>
);

const cardVariants = {
  hidden: { opacity: 0, y: 40, scale: 0.95 },
  visible: (index) => ({
    opacity: 1,
    y: 0,
    scale: 1,
    transition: {
      delay: index * 0.15,
      duration: 0.6,
      ease: [0.22, 1, 0.36, 1]
    }
  })
};

const FrameCard = ({ img, heading, index, link, ready }) => (
  <motion.section
    className="w-full"
    custom={index}
    initial="hidden"
    animate="visible"
    variants={cardVariants}
  >
    <Link
      to={link}
      className="mx-auto flex flex-col items-center hover:opacity-90 transition-opacity"
      style={{ maxWidth: 600, padding: index === 0 ? '1.5rem 1.25rem' : '0.25rem 1.25rem 1.5rem 1.25rem' }}
    >
      {/* Fixed 4:3 box: CMS images are cropped to 4:3 and covered, so the box never changes size. */}
      <div
        className={`aspect-[4/3] w-full max-w-130 overflow-hidden rounded-3xl ${
          ready && !img ? 'bg-[#767e90]' : 'bg-gray-100'
        }`}
      >
        {ready && img ? (
          <img
            src={img}
            alt={heading}
            className="block h-full w-full object-cover"
            loading={index < 2 ? 'eager' : 'lazy'}
            decoding="async"
          />
        ) : null}
      </div>

      <h2
        className="mt-3 sm:mt-4 text-center text-black font-medium tracking-[0.02em]"
        style={{
          fontFamily: "'Cormorant Garamond', serif",
          fontSize: 'clamp(2rem, 5vw, 3rem)',
        }}
      >
        {heading}
      </h2>

      <OrnamentalDivider />
    </Link>
  </motion.section>
);

const Home = () => {
  const { raw, loaded } = useSiteSettings();
  const buttons = mergeLandingButtons(raw.landing);

  return (
    <>
      <main className="w-full bg-white pt-12">
        <div className="w-full flex flex-col">
          {buttons.map((button, index) => (
            <FrameCard key={button.id} index={index} ready={loaded} {...button} />
          ))}
        </div>
      </main>
      <Footer />
    </>
  );
};

export default Home;
