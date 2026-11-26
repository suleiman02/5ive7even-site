import {CartItem, MenuItem, OptionItem, OrderRecord} from '../types/controlSheet';

export interface OrderSuggestion {
  id: string;
  title: string;
  reason: string;
  menuItem: MenuItem;
  baseOption?: OptionItem;
  dipOption?: OptionItem;
  price: number;
  tag: string;
}

export function getSmartOrderSuggestions({
  cart,
  menu,
  options,
  orders,
  limit = 3,
}: {
  cart: CartItem[];
  menu: MenuItem[];
  options: OptionItem[];
  orders: OrderRecord[];
  limit?: number;
}): OrderSuggestion[] {
  const availableMenu = menu.filter((m) => m.available);
  const baseOptions = options.filter((o) => o.group === 'base' && o.available);
  const dipOptions = options.filter((o) => o.group === 'dip' && o.available);

  const findMenu = (id: string) => availableMenu.find((m) => m.id === id);
  const findDip = (namePart: string) =>
    dipOptions.find((d) => d.name.toLowerCase().includes(namePart.toLowerCase())) ??
    dipOptions[0];
  const findBase = (namePart: string) =>
    baseOptions.find((b) => b.name.toLowerCase().includes(namePart.toLowerCase())) ??
    baseOptions[0];

  const suggestions: OrderSuggestion[] = [];
  const usedKeys = new Set<string>();

  const pushSuggestion = (s: OrderSuggestion | null) => {
    if (!s || usedKeys.has(s.id) || suggestions.length >= limit) return;
    usedKeys.add(s.id);
    suggestions.push(s);
  };

  const hasDrinkInCart = cart.some(
    (c) =>
      Boolean(c.pairedDrink) ||
      c.category === 'Drinks' ||
      availableMenu.find((m) => m.id === c.menuId)?.category === 'Drinks'
  );
  const hasExtraDipInCart = cart.some((c) => c.menuId === 'M04');
  const hasLargeInCart = cart.some((c) => c.menuId === 'M03');
  const hasMediumInCart = cart.some((c) => c.menuId === 'M02');
  const onlySmallInCart =
    cart.length > 0 && cart.every((c) => c.menuId === 'M01');

  const cartDipNames = cart
    .map((c) => c.dipOption?.name)
    .filter((n): n is string => Boolean(n));

  const extraDipMenu = findMenu('M04');
  const smallCombo = findMenu('M01');
  const mediumCombo = findMenu('M02');
  const largeCombo = findMenu('M03');
  const preferredDrink =
    findMenu('D02') ??
    availableMenu.find((m) => m.category === 'Drinks');

  // 0. If customer has food in bag and hasn't added the required drink yet
  if (cart.length > 0 && !hasDrinkInCart && preferredDrink) {
    pushSuggestion({
      id: `req-drink-${preferredDrink.id}`,
      title: `Add ${preferredDrink.name}`,
      reason: 'Required: 1 drink per order — chilled and ready to pack',
      menuItem: preferredDrink,
      price: preferredDrink.price,
      tag: 'Required drink',
    });
  }

  // 1. Complementary Dip Pairing when customer already has a combo in bag
  if (cart.length > 0 && !hasExtraDipInCart && extraDipMenu) {
    const pickedFire = cartDipNames.some((n) => n.includes('Fire'));
    const pickedCream = cartDipNames.some((n) => n.includes('Cream'));
    const pairedDip = pickedFire
      ? findDip('Cream')
      : pickedCream
        ? findDip('Fire')
        : findDip('Red');

    if (pairedDip) {
      pushSuggestion({
        id: `dip-${pairedDip.id}`,
        title: `Extra ${pairedDip.name} Tub`,
        reason: pickedFire
          ? 'Cool cream contrast to balance your spiced 7even Fire pick'
          : pickedCream
            ? 'Add smoky heat alongside your smooth 7even Cream dip'
            : 'Pairs well with fries and sweet fried yam for double dipping',
        menuItem: extraDipMenu,
        dipOption: pairedDip,
        price: extraDipMenu.price + pairedDip.extra_price,
        tag: 'Smart pairing',
      });
    }
  }

  // 2. If customer has a single Small Combo, suggest Medium Mix or Yam
  if (onlySmallInCart && mediumCombo) {
    const mixBase = findBase('Mix');
    const altDip = findDip('Fire');
    pushSuggestion({
      id: `upgrade-${mediumCombo.id}-${mixBase?.id ?? 'b'}`,
      title: `${mediumCombo.name} (${mixBase?.name ?? 'Fries & Yam Mix'})`,
      reason: 'Get both crispy fries and sweet fried yam in one Medium box',
      menuItem: mediumCombo,
      baseOption: mixBase,
      dipOption: altDip,
      price:
        mediumCombo.price +
        (mixBase?.extra_price ?? 0) +
        (altDip?.extra_price ?? 0),
      tag: 'Popular mix',
    });
  }

  // 3. Personal history favorite not yet in bag
  if (orders.length > 0) {
    const recentSnapshot = orders
      .flatMap((o) => o.cart_snapshot ?? [])
      .find(
        (snap) =>
          availableMenu.some((m) => m.id === snap.menuId) &&
          !cart.some(
            (c) =>
              c.menuId === snap.menuId &&
              c.dipOption?.id === snap.dipOption?.id
          )
      );

    if (recentSnapshot) {
      const matchedMenu = findMenu(recentSnapshot.menuId);
      if (matchedMenu) {
        const labelParts = [
          recentSnapshot.baseOption?.name,
          recentSnapshot.dipOption?.name,
        ]
          .filter(Boolean)
          .join(' · ');
        pushSuggestion({
          id: `history-${matchedMenu.id}-${recentSnapshot.dipOption?.id ?? 'd'}`,
          title: labelParts
            ? `${matchedMenu.name} (${labelParts})`
            : matchedMenu.name,
          reason: 'Based on your recent 5ive7even order',
          menuItem: matchedMenu,
          baseOption: recentSnapshot.baseOption,
          dipOption: recentSnapshot.dipOption,
          price:
            matchedMenu.price +
            (recentSnapshot.baseOption?.extra_price ?? 0) +
            (recentSnapshot.dipOption?.extra_price ?? 0),
          tag: 'Your usual',
        });
      }
    }
  }

  // 4. Sharing Large Combo suggestion if not already in bag
  if (!hasLargeInCart && largeCombo) {
    const fireDip = findDip('Fire');
    pushSuggestion({
      id: `share-${largeCombo.id}`,
      title: `${largeCombo.name} · Fries & Yam`,
      reason: 'Both crispy fries & sweet yam together (~650 g)',
      menuItem: largeCombo,
      dipOption: fireDip,
      price: largeCombo.price + (fireDip?.extra_price ?? 0),
      tag: 'Best value',
    });
  }

  // 5. Recommended Medium Combo fallback when bag is empty or light
  if (!hasMediumInCart && mediumCombo) {
    const yamBase = findBase('Yam');
    const redDip = findDip('Red');
    pushSuggestion({
      id: `rec-${mediumCombo.id}`,
      title: `${mediumCombo.name} · ${yamBase?.name ?? 'Yam'}`,
      reason: 'Most ordered solo meal with rich 7even Red dip',
      menuItem: mediumCombo,
      baseOption: yamBase,
      dipOption: redDip,
      price:
        mediumCombo.price +
        (yamBase?.extra_price ?? 0) +
        (redDip?.extra_price ?? 0),
      tag: 'Most ordered',
    });
  }

  // 6. Extra Dip Tub fallback if bag is empty or already has Medium/Large
  if (extraDipMenu) {
    const creamDip = findDip('Cream');
    if (creamDip) {
      pushSuggestion({
        id: `extra-${creamDip.id}`,
        title: `Extra ${creamDip.name} Tub`,
        reason: 'Keep a spare house dip tub ready for the last fries',
        menuItem: extraDipMenu,
        dipOption: creamDip,
        price: extraDipMenu.price + creamDip.extra_price,
        tag: 'Quick add',
      });
    }
  }

  // 7. Small Combo quick snack fallback
  if (smallCombo && suggestions.length < limit) {
    const friesBase = findBase('Fries');
    const creamDip = findDip('Cream');
    pushSuggestion({
      id: `snack-${smallCombo.id}`,
      title: `${smallCombo.name} · ${friesBase?.name ?? 'Fries'}`,
      reason: 'Crisp solo portion cooked hot in minutes',
      menuItem: smallCombo,
      baseOption: friesBase,
      dipOption: creamDip,
      price:
        smallCombo.price +
        (friesBase?.extra_price ?? 0) +
        (creamDip?.extra_price ?? 0),
      tag: 'Light pick',
    });
  }

  return suggestions.slice(0, limit);
}
