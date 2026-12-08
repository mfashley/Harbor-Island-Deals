
"use client";

import { useState } from "react";

export default function Help() {
  const [subject, setSubject] = useState("");
  const [description, setDescription] = useState("");
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    if (!subject.trim() || !description.trim()) {
      return;
    }

    
    console.log({
      subject,
      description,
    });

    setSubmitted(true);
    setSubject("");
    setDescription("");
  };

  return (
    <main className="home-hero min-h-screen">

      <section className="mx-auto max-w-7xl px-6 py-16 md:py-24">

        <div className="grid grid-cols-1 items-center gap-12 md:grid-cols-2 md:gap-16">

          {/* Left Column - FAQ Introduction */}
          <div className="flex flex-col items-start gap-6">

              <p className="text-sm font-bold uppercase tracking-[0.2em] text-[#D5B779]">
               Help & Support
              </p>
              <h1 className="text-4xl font-bold leading-tight text-white md:text-5xl">
                We're here to help!
                <span className="block text-[#D5B779]">
                  What do you need?
                </span>
              </h1>
              <h2 className="text-2xl font-bold leading-tight text-white md:text-2xl">
              Q: How do I manually submit deals I found?
              </h2>
                <p className="max-w-xl text-lg leading-relaxed text-[#F4F7FA]">
                 You can manually submit deals via the link to the Manual submission page located on the navigation bar.
                 Click on that link then pick an option that best suits your deal.
                 You can use either:
                  <span className="block text-[#D5B779]">
                    Link.
                  </span>

                  <span className="block text-[#D5B779]">
                    QR.
                  </span>
                 
                  <span className="block text-[#D5B779]">
                    Photo.
                  </span>

                </p>

                
                <h2 className="text-2xl font-bold leading-tight text-white md:text-2xl">
                Q: How do I manually submit a bug or issue report?
                </h2>
                <p className="max-w-xl text-lg leading-relaxed text-[#F4F7FA]">
                 You can submit reports via the link to the Help page located on the navigation bar.
                 Click on that link the pick an option that best suits your deal.
                 Navigate to the right column of the help screen, and see the form titled: "Submit a Request".
                </p>
                
                <h2 className="text-2xl font-bold leading-tight text-white md:text-2xl">
                Q: How do I find a relevant deal?
                </h2>
                 <p className="max-w-xl text-lg leading-relaxed text-[#F4F7FA]">
                 You can find all deals we have collect via the link to the Catalog located on the navigation bar.
                 Clicking that will send you to the catalog, where you can search through all deals or 
                 filter through them to best suit your search. You can search by name, category, or product type.
                </p>



          </div>

          {/* Right Column - Contact Form */}
          <div className="relative rounded-2xl   p-6 shadow-xl md:p-8">

            <h2 className="mb-2 text-2xl font-bold text-white">
              Submit a Request
            </h2>

            <p className="mb-8 text-sm text-[#B8C7D3]">
              Have a question or encountered an issue? 
              Let us know below.
            </p>

            <form onSubmit={handleSubmit} className="flex flex-col gap-6">

              {/* Subject */}
              <div className="flex flex-col gap-2">

                <label
                  htmlFor="subject"
                  className="text-sm font-semibold text-white"
                >
                  Subject
                </label>

                <input
                  id="subject"
                  type="text"
                  placeholder="e.g. Report a bug"
                  value={subject}
                  onChange={(e) => {
                    setSubject(e.target.value);
                    setSubmitted(false);
                  }}
                  required
                  className="w-full rounded-lg border border-[#254357] bg-[#071B2B] px-4 py-3 text-white placeholder-[#B8C7D3] outline-none transition focus:border-[#D5B779]"
                />

              </div>

              {/* Description */}
              <div className="flex flex-col gap-2">

                <label
                  htmlFor="description"
                  className="text-sm font-semibold text-white"
                >
                  Description
                </label>

                <textarea
                  id="description"
                  placeholder="Tell us a little more about what you need help with..."
                  value={description}
                  onChange={(e) => {
                    setDescription(e.target.value);
                    setSubmitted(false);
                  }}
                  rows={6}
                  required
                  className="w-full resize-y rounded-lg border border-[#254357] bg-[#071B2B] px-4 py-3 text-white placeholder-[#B8C7D3] outline-none transition focus:border-[#D5B779]"
                />

              </div>

              {/* Submit Button */}
              <button
                type="submit"
                className="w-full rounded-lg bg-[#1C6378] px-6 py-3 font-semibold text-white transition hover:bg-[#D5B779] hover:text-[#071B2B]"
              >
                Submit Request
              </button>

              {/* Success Message */}
              {submitted && (
                <p
                  role="status"
                  className="text-center text-sm font-medium text-[#D5B779]"
                >
                  Thank you! Your request has been submitted.
                </p>
              )}

            </form>

          </div>

        </div>

      </section>

    </main>
  );
}
