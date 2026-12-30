import StreamPlayer from '../../../../../../components/StreamPlayer';

export default async function EmbedTvPage({ params, searchParams }) {
  const { id, season, episode } = await params;
  const query = (await searchParams) || {};
  const startAt = Number(query.t || query.startAt || query.start || 0);

  return (
    <StreamPlayer
      id={id}
      season={season}
      episode={episode}
      startAt={Number.isFinite(startAt) && startAt > 0 ? startAt : undefined}
      title={typeof query.title === 'string' ? query.title : undefined}
      rating={typeof query.rating === 'string' ? query.rating : undefined}
      advisory={typeof query.advisory === 'string' ? query.advisory : undefined}
      platform={typeof query.platform === 'string' ? query.platform : undefined}
      userRating={typeof query.userRating === 'string' ? query.userRating : undefined}
      lang={typeof query.lang === 'string' ? query.lang : 'id'}
      sub={typeof query.sub === 'string' ? query.sub : undefined}
      autoplay={query.autoplay !== '0' && query.autoplay !== 'false'}
      muted={query.muted === '1' || query.muted === 'true'}
    />
  );
}
