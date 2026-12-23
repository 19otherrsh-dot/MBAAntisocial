import Programme from '@campus/ui/help/Programme';

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <Programme id={(await params).id} back={{ href: '/help/programmes', label: 'Programmes' }} />;
}
