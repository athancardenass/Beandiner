import type { MouseEvent } from "react";
import { Icon } from "./ui/graphics";

type OurStoryPageProps = {
  menuHref: string;
  onPageLink: (event: MouseEvent<HTMLAnchorElement>) => void;
  mapsUrl: string;
};

export default function OurStoryPage({ menuHref, onPageLink, mapsUrl }: OurStoryPageProps) {
  return (
    <section className="brand-story our-story-page" aria-labelledby="our-story-title">
      <div className="brand-photo reveal">
        <img
          src="./images/menu/diner-showcase.webp"
          alt="Refreshing Bean Diner signature ice drinks served at Bayambang café"
          loading="eager"
          width="1000"
          height="750"
        />
        <span className="photo-note handwritten">
          Good coffee tastes better when it’s shared. Tara, kape tayo sa Bean Diner.
        </span>
      </div>
      <div className="brand-copy reveal">
        <h1 id="our-story-title">
          More than coffee and food
          <br />made with <em>passion.</em>
        </h1>
        <p>
          Bean Diner is the inspiring collaboration of two former OFWs — a
          skilled chef and a passionate barista — who have brought their
          international experience home. United by their love for their
          crafts, they serve world-class quality food and beverages at prices
          that stay friendly to the community. Every dish and cup is made with
          care, blending global flavors with local warmth, so everyone can
          enjoy exceptional taste without breaking the budget.
        </p>
        <span className="brand-signature handwritten">Tara, kain at kape tayo.</span>
        <div className="story-next">
          <a className="button" href={menuHref} onClick={onPageLink}>
            See the menu <Icon name="arrow" />
          </a>
          <a className="story-next-visit" href={mapsUrl} target="_blank" rel="noopener noreferrer">
            <strong>Visit us on Gen. Antonio Luna St.</strong>
            <span>Weekdays 9:00 AM to 11:00 PM</span>
            <span>Weekends 11:00 AM to 11:00 PM</span>
          </a>
        </div>
      </div>
    </section>
  );
}
