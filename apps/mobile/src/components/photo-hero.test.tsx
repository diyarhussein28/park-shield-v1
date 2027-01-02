import { StyleSheet } from 'react-native';
import { render, screen } from '@testing-library/react-native';
import { PhotoHero } from './photo-hero';

/** All props objects in the rendered tree (RNTL 14 has no UNSAFE_ prop queries). */
type Node = { props?: Record<string, unknown>; children?: (Node | string)[] | null };
const allProps = (node: Node | Node[] | null): Record<string, unknown>[] => {
  if (!node) return [];
  if (Array.isArray(node)) return node.flatMap(allProps);
  const kids = (node.children ?? []).filter((k): k is Node => typeof k !== 'string');
  return [node.props ?? {}, ...kids.flatMap(allProps)];
};
const withFill = (fill: string) => allProps(screen.toJSON() as Node).filter((p) => p.fill === fill);

const photo = { uri: 'file:///hero.jpg' };

describe('PhotoHero fade (simulator screen test 2026-12-20, D1)', () => {
  it('draws the bottom fade for the box height in points, so it ends exactly at the bottom edge', async () => {
    await render(<PhotoHero source={photo} height={412} />);
    const [fade] = withFill('url(#photoFade)');
    // A number, not "100%": react-native-svg caches a percentage height from an earlier size.
    expect(fade.height).toBe(412);
    expect(Number(fade.y ?? 0)).toBe(0);
    const stops = allProps(screen.toJSON() as Node).filter((p) => p.offset !== undefined);
    // The last stop of the bottom fade is the full background.
    expect(stops.find((p) => p.offset === '1' || p.offset === 1)?.stopOpacity).toBe(1);
  });

  it('redraws the fade for the new height when the box shrinks (the welcome text arrives)', async () => {
    const view = await render(<PhotoHero source={photo} height={559} />);
    expect(withFill('url(#photoFade)')[0].height).toBe(559);
    await view.rerender(<PhotoHero source={photo} height={412} />);
    expect(withFill('url(#photoFade)')[0].height).toBe(412);
  });

  it('the top scrim is drawn for its own height in points too', async () => {
    await render(<PhotoHero source={photo} height={300} topScrim={104} />);
    expect(withFill('url(#photoTopScrim)')[0].height).toBe(104);
  });
});

describe('the bottom edge (owner test 2027-01-02: a bright line under the welcome photo)', () => {
  it.each(['cover', 'contain'] as const)(
    '%s: the photo ends 1 pt above the fade, so rounding to pixels never leaves a bare row of it',
    async (fit) => {
      await render(<PhotoHero source={photo} height={345.33} fit={fit} imageTestID="photo" />);
      const ids = fit === 'contain' ? ['photo', 'photo-hero-fill'] : ['photo'];
      for (const id of ids) {
        const image = screen.getByTestId(id, { includeHiddenElements: true });
        expect(StyleSheet.flatten(image.props.style).bottom).toBe(1);
      }
      expect(withFill('url(#photoFade)')[0].height).toBe(345.33);
    },
  );
});

describe('the owner’s own photo (owner test 2026-12-20: it came out cropped)', () => {
  it('contain shows the whole photo over a blurred copy that fills the box', async () => {
    await render(
      <PhotoHero
        source={{ uri: 'file:///p.jpg' }}
        height={300}
        fit="contain"
        imageTestID="photo"
      />,
    );
    const photo = screen.getByTestId('photo', { includeHiddenElements: true });
    expect(photo.props.contentFit).toBe('contain');
    const fill = screen.getByTestId('photo-hero-fill', { includeHiddenElements: true });
    expect(fill.props.contentFit).toBe('cover');
    expect(fill.props.blurRadius).toBeGreaterThan(0);
    // A navy veil over the blur keeps the header readable over a light photo.
    expect(screen.getByTestId('photo-hero-veil', { includeHiddenElements: true })).toBeTruthy();
  });

  it('contain puts the photo below the header (the top scrim), never under the greeting', async () => {
    await render(
      <PhotoHero
        source={{ uri: 'file:///p.jpg' }}
        height={500}
        topScrim={180}
        fit="contain"
        imageTestID="photo"
      />,
    );
    const photo = screen.getByTestId('photo', { includeHiddenElements: true });
    expect(StyleSheet.flatten(photo.props.style)).toEqual(expect.objectContaining({ top: 180 }));
  });

  it('the bundled photos keep filling the box', async () => {
    await render(<PhotoHero source={1} height={300} imageTestID="photo" />);
    expect(screen.getByTestId('photo', { includeHiddenElements: true }).props.contentFit).toBe(
      'cover',
    );
    expect(screen.queryByTestId('photo-hero-fill', { includeHiddenElements: true })).toBeNull();
  });
});
