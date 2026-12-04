
import Image from "next/image";
import Link from "next/link";

export default function About() {
  return (
    <main className="min-h-screen ">

      <section className="mx-auto max-w-7xl px-6 py-16 md:py-24">

        <div className="grid grid-cols-1 items-center gap-12 md:grid-cols-2 md:gap-16">

          {/* Left Column - Introduction */}
          <div className="flex flex-col items-start gap-6">

            <p className="text-sm font-bold uppercase tracking-[0.2em] text-[#D5B779]">
              Harbour Island Marina of Sewaren
            </p>

            <h1 className="text-4xl font-bold leading-tight text-white md:text-5xl">
              About
              <span className="block text-[#D5B779]">
                Harbour Island Marina
              </span>
            </h1>
            <p className="max-w-xl text-lg leading-relaxed text-[#F4F7FA]">
              Harbour Island Marina is a marina located in Sewaren, New Jersey, run with the specific goal of providing boat maintenance,
              docking space, and a variety of other services for a maritime enthusiast. We have been operating since 1996 and growing ever since. We're a small but passionate team, dedicated to enjoying a 
              small aspect of our little blue world.
            </p>
            <Link
              href="/help"
              className="inline-flex min-h-10 items-center justify-center rounded-lg bg-[#D5B779] px-6 py-2 text-lg font-bold text-[#071B2B] transition-colors hover:bg-[#E7CB91] focus-visible:outline-4 focus-visible:outline-offset-4 focus-visible:outline-white"
            >
              Need help, we got you.
              <span aria-hidden="true" className="ml-3">→</span>
            </Link>


          </div>

          {/* Right Column - Marina Image */}
          <div className="relative min-h-[300px] overflow-hidden rounded-2xl border border-[#254357] md:min-h-[450px]">

            <Image
              src="/images/marina.jpg"
              alt="High tide at Sewaren Marina"
              fill
              priority
              sizes="(max-width: 768px) 100vw, 50vw"
              className="object-cover"
            />
          </div>
        </div>

      </section>

      
      {/* Google Maps Integration */}
      <section className="mx-auto max-w-7xl px-6 pb-16 md:pb-24">

        <div className="mb-8">
          <p className="text-sm font-bold uppercase tracking-[0.2em] text-[#D5B779]">
            Find Us
          </p>

          <h2 className="mt-2 text-3xl font-bold text-white md:text-4xl">
            Visit Harbour Island Marina
          </h2>

          <p className="mt-4 max-w-2xl text-lg leading-relaxed text-[#F4F7FA]">
            Come visit us in Sewaren, New Jersey. We're looking forward
            to seeing you!
          </p>
        </div>

        <div className="overflow-hidden rounded-2xl border border-[#254357]">
          <iframe
            src="https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d24157.824907096834!2d-74.27589658904138!3d40.55108417931199!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x89c3b50337b68221%3A0x5f0190417457d6e6!2sSewaren%2C%20Woodbridge%20Township%2C%20NJ!5e1!3m2!1sen!2sus!4v1796331736161!5m2!1sen!2sus"
            width="100%"
            height="450"
            style={{ border: 0 }}
            allowFullScreen
            loading="lazy"
            referrerPolicy="no-referrer-when-downgrade"
            title="Harbour Island Marina Google Maps Location"
          />
        </div>


      </section>


    </main>
  );
}
