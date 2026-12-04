import pdfMake from 'pdfmake/build/pdfmake';
import interRegular from '@expo-google-fonts/inter/400Regular/Inter_400Regular.ttf?url';
import interBold from '@expo-google-fonts/inter/700Bold/Inter_700Bold.ttf?url';
import barlowHeading from '@expo-google-fonts/barlow-condensed/800ExtraBold/BarlowCondensed_800ExtraBold.ttf?url';

const fontUrl = path => new URL(path, window.location.origin).href;
pdfMake.addFonts({
  Inter: { normal: fontUrl(interRegular), bold: fontUrl(interBold) },
  Barlow: { normal: fontUrl(barlowHeading) }
});

export function downloadResume(resume) {
  const content = [];
  function section(title, rows) {
    if (!rows.length) return;
    content.push({
      headlineLevel: 1,
      margin: [0, 12, 0, 3],
      table: { widths: ['*'], body: [[{ text: title.toUpperCase(), style: 'heading' }]] },
      layout: {
        hLineWidth: edge => edge === 1 ? 0.7 : 0,
        hLineColor: () => '#756B73',
        vLineWidth: () => 0,
        paddingLeft: () => 0, paddingRight: () => 0, paddingTop: () => 0, paddingBottom: () => 2
      }
    }, ...rows);
  }

  if (resume.name) content.push({ text: resume.name, font: 'Barlow', fontSize: 28 });
  if (resume.email) content.push({ text: resume.email });
  section('Education', resume.education ? [resume.education] : []);
  section('Technical Skills', resume.skills.length ? [{
    ul: resume.skills.map(group => ({ text: [{ text: group.label + ': ', bold: true }, group.text] }))
  }] : []);
  section('Projects', resume.projects.map(project => ({
    margin: [0, 0, 0, 6],
    stack: [
      { text: [{ text: project.name, bold: true }, project.status && ' · ' + project.status] },
      ...(project.details ? [project.details] : []),
      ...(project.stack ? [{ text: project.stack, fontSize: 9 }] : [])
    ]
  })));
  section('Certifications', resume.certificates.length ? [{ ul: resume.certificates.map(entry => entry.text) }] : []);

  const filename = resume.name.trim().replace(/[<>:"/\\|?*\u0000-\u001f]+/g, ' ').trim().slice(0, 100);
  return pdfMake.createPdf({
    info: { title: [resume.name, 'Resume'].filter(Boolean).join(' – ') },
    pageSize: 'A4',
    pageMargins: [42, 38, 42, 38],
    defaultStyle: { font: 'Inter', fontSize: 10.5, lineHeight: 1.2, color: '#281C2A' },
    styles: { heading: { font: 'Barlow', fontSize: 15 } },
    // Move the table and its heading together when the section body starts on the next page.
    pageBreakBefore: (node, page) => node.headlineLevel === 1 && page.getFollowingNodesOnPage().every(next => next.style === 'heading'),
    content
  }).download(filename ? filename + ' - Resume.pdf' : 'Resume.pdf');
}
