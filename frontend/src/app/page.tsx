import Image from "next/image";
import Link from "next/link";

export default function Home() {
  return (
    <div className="home-hero">
      <section className="home-hero__layout" aria-labelledby="home-title">
        <div className="home-hero__copy">
          <h1 id="home-title" className="home-hero__title">
            Welcome to <span>Harbor Island Deals</span>
          </h1>

          <p className="home-hero__intro">
            Harbor Island Deals brings maritime discounts together in one place.
            Browse deals for your boat, dock, and time on the water. You can also
            create an account to share deals you find by link or QR code and send
            us feedback. Brought to you by Harbour Island Marina in Sewaren,
            New Jersey.
          </p>

          <Link href="/catalog" className="home-hero__button">
            Explore the Catalog
          </Link>
        </div>

        <div className="home-hero__photo">
          <Image
            src="/images/hightide.jpg"
            alt="Boats and docks at Harbour Island Marina at high tide"
            fill
            priority
            sizes="(max-width: 900px) 90vw, 40vw"
            className="object-cover"
          />
        </div>
      </section>
    </div>
  );
}