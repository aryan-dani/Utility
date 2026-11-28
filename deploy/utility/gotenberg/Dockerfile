FROM gotenberg/gotenberg:8

# Install clean native TrueType fonts for common slide decks so LibreOffice never
# relies on PowerPoint's EOT/MTX-compressed `.fntdata` embeds (which libeot0 can
# corrupt on composite glyphs with hinting instructions).
USER root

ARG POPPINS_COMMIT=8b0a1d0f5983c89bc2b93f1b5fb55f9e252744b5

RUN apt-get update \
  && apt-get install -y --no-install-recommends \
      ca-certificates \
      curl \
      fonts-roboto-unhinted \
      fonts-lato \
      fonts-open-sans \
      fonts-montserrat \
      fonts-inter \
      fonts-adobe-sourcesans3 \
      fonts-cabin \
      fonts-karla \
      fonts-quicksand \
      fonts-firacode \
  && mkdir -p /usr/local/share/fonts/poppins \
  && for f in \
      Poppins-Regular.ttf \
      Poppins-Italic.ttf \
      Poppins-Medium.ttf \
      Poppins-MediumItalic.ttf \
      Poppins-SemiBold.ttf \
      Poppins-SemiBoldItalic.ttf \
      Poppins-Bold.ttf \
      Poppins-BoldItalic.ttf; do \
      curl -fsSL \
        "https://raw.githubusercontent.com/google/fonts/${POPPINS_COMMIT}/ofl/poppins/${f}" \
        -o "/usr/local/share/fonts/poppins/${f}"; \
    done \
  && fc-cache -f \
  && rm -rf /var/lib/apt/lists/*

USER gotenberg
