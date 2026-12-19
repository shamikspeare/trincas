import React, { useEffect, useState } from 'react';
import Breadcrumb from '../Breadcrumb';
import PressCard from '../PressCard';
import { supabase } from '../../lib/supabase';

const Press = () => {
  const [cards, setCards] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchCards = async () => {
      setLoading(true);
      const { data, error } = await supabase
        .from('press_cards')
        .select('id, logo_url, logo_bg_color, headline, author, link, published_on, sort_order')
        .order('sort_order', { ascending: true })
        .order('created_at', { ascending: true });

      if (!error && data) {
        setCards(data);
      } else {
        console.error('Failed to fetch press cards:', error);
      }
      setLoading(false);
    };

    fetchCards();
  }, []);

  return (
    <main className="w-full bg-white min-h-screen grid">
      <div className="col-start-1 row-start-1 w-full z-40 pointer-events-none">
        <Breadcrumb items={[{ label: 'Home', link: '/' }, { label: 'Press' }]} />
      </div>

      <div className="col-start-1 row-start-1 w-full pb-6 pt-10">
        {/* Header */}
        <div className="max-w-7xl mx-auto px-6 lg:px-8 mt-[10px] mb-8 text-center">
          <h1 className="text-3xl font-serif tracking-wide text-gray-900">
            PRESS
          </h1>
          <p className="mt-2 text-xs text-gray-600 mx-8 italic">
            A curated archive of media features, editorial highlights, and press coverage.
            Documenting our work and milestones as published across global outlets.
          </p>
        </div>

        {/* Gallery */}
        <div className="max-w-7xl mx-auto px-6 lg:px-8 min-h-[40vh]">
          {loading ? (
            <div className="flex justify-center items-center h-40">
              <span className="text-sm text-gray-400">loading...</span>
            </div>
          ) : cards.length === 0 ? (
            <div className="text-center text-sm text-gray-500 mt-10">
              No press items available yet.
            </div>
          ) : (
            <div className="mx-auto flex max-w-2xl flex-col gap-6">
              {cards.map((card) => (
                <PressCard key={card.id} card={card} />
              ))}
            </div>
          )}
        </div>
      </div>
    </main>
  );
};

export default Press;
