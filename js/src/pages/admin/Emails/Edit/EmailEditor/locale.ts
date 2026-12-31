import { _x } from '@wordpress/i18n'

/**
 * 信件編輯器（j7-easy-email-*）的介面文字（#484）
 *
 * key 是套件原始碼裡的英文，不能改；升級套件後若有新增文字，補在這裡。
 * 一律帶 `email editor` context，避免 Text、Image 這類短字與其他頁面的翻譯互相影響。
 *
 * 刻意不收錄「Make it easy for everyone to compose emails!」：那是新增文字元件時
 * 寫進信件的預設內文，不是介面文字。
 */
export const getEmailEditorLocale = (): Record<string, string> => ({
	Wrapper: _x('Wrapper', 'email editor', 'power-course'),
	Page: _x('Page', 'email editor', 'power-course'),
	Section: _x('Section', 'email editor', 'power-course'),
	Column: _x('Column', 'email editor', 'power-course'),
	Text: _x('Text', 'email editor', 'power-course'),
	Image: _x('Image', 'email editor', 'power-course'),
	Group: _x('Group', 'email editor', 'power-course'),
	Button: _x('Button', 'email editor', 'power-course'),
	Divider: _x('Divider', 'email editor', 'power-course'),
	Spacer: _x('Spacer', 'email editor', 'power-course'),
	Carousel: _x('Carousel', 'email editor', 'power-course'),
	Hero: _x('Hero', 'email editor', 'power-course'),
	Navbar: _x('Navbar', 'email editor', 'power-course'),
	Social: _x('Social', 'email editor', 'power-course'),
	Raw: _x('Raw', 'email editor', 'power-course'),
	Template: _x('Template', 'email editor', 'power-course'),
	'Accordion element': _x('Accordion element', 'email editor', 'power-course'),
	'Accordion title': _x('Accordion title', 'email editor', 'power-course'),
	'Accordion text': _x('Accordion text', 'email editor', 'power-course'),
	Accordion: _x('Accordion', 'email editor', 'power-course'),
	Table: _x('Table', 'email editor', 'power-course'),
	undo: _x('undo', 'email editor', 'power-course'),
	redo: _x('redo', 'email editor', 'power-course'),
	'Uploading...': _x('Uploading...', 'email editor', 'power-course'),
	'Upload failed': _x('Upload failed', 'email editor', 'power-course'),
	Preview: _x('Preview', 'email editor', 'power-course'),
	Remove: _x('Remove', 'email editor', 'power-course'),
	Tab: _x('Tab', 'email editor', 'power-course'),
	Item: _x('Item', 'email editor', 'power-course'),
	'Picker...': _x('Picker...', 'email editor', 'power-course'),
	Link: _x('Link', 'email editor', 'power-course'),
	Apply: _x('Apply', 'email editor', 'power-course'),
	Target: _x('Target', 'email editor', 'power-course'),
	blank: _x('blank', 'email editor', 'power-course'),
	self: _x('self', 'email editor', 'power-course'),
	Underline: _x('Underline', 'email editor', 'power-course'),
	off: _x('off', 'email editor', 'power-course'),
	on: _x('on', 'email editor', 'power-course'),
	'Font family': _x('Font family', 'email editor', 'power-course'),
	'Import font': _x('Import font', 'email editor', 'power-course'),
	'Points to a hosted css file': _x(
		'Points to a hosted css file',
		'email editor',
		'power-course'
	),
	Name: _x('Name', 'email editor', 'power-course'),
	Href: _x('Href', 'email editor', 'power-course'),
	attributes: _x('attributes', 'email editor', 'power-course'),
	'Email Setting': _x('Email Setting', 'email editor', 'power-course'),
	Subject: _x('Subject', 'email editor', 'power-course'),
	SubTitle: _x('SubTitle', 'email editor', 'power-course'),
	Width: _x('Width', 'email editor', 'power-course'),
	Breakpoint: _x('Breakpoint', 'email editor', 'power-course'),
	'Allows you to control on which breakpoint the layout should go desktop/mobile.':
		_x(
			'Allows you to control on which breakpoint the layout should go desktop/mobile.',
			'email editor',
			'power-course'
		),
	'Theme Setting': _x('Theme Setting', 'email editor', 'power-course'),
	'Line height': _x('Line height', 'email editor', 'power-course'),
	'Font weight': _x('Font weight', 'email editor', 'power-course'),
	'Text color': _x('Text color', 'email editor', 'power-course'),
	Background: _x('Background', 'email editor', 'power-course'),
	'Content background': _x(
		'Content background',
		'email editor',
		'power-course'
	),
	'User style': _x('User style', 'email editor', 'power-course'),
	Padding: _x('Padding', 'email editor', 'power-course'),
	'Top (px)': _x('Top (px)', 'email editor', 'power-course'),
	'Left (px)': _x('Left (px)', 'email editor', 'power-course'),
	'Bottom (px)': _x('Bottom (px)', 'email editor', 'power-course'),
	'Right (px)': _x('Right (px)', 'email editor', 'power-course'),
	'Background color': _x('Background color', 'email editor', 'power-course'),
	'No repeat': _x('No repeat', 'email editor', 'power-course'),
	Repeat: _x('Repeat', 'email editor', 'power-course'),
	'Repeat X': _x('Repeat X', 'email editor', 'power-course'),
	'Repeat Y': _x('Repeat Y', 'email editor', 'power-course'),
	'Background image': _x('Background image', 'email editor', 'power-course'),
	'The image suffix should be .jpg, jpeg, png, gif, etc. Otherwise, the picture may not be displayed normally.':
		_x(
			'The image suffix should be .jpg, jpeg, png, gif, etc. Otherwise, the picture may not be displayed normally.',
			'email editor',
			'power-course'
		),
	'Background repeat': _x('Background repeat', 'email editor', 'power-course'),
	'Background size': _x('Background size', 'email editor', 'power-course'),
	Border: _x('Border', 'email editor', 'power-course'),
	'Border radius': _x('Border radius', 'email editor', 'power-course'),
	'Class name': _x('Class name', 'email editor', 'power-course'),
	Iteration: _x('Iteration', 'email editor', 'power-course'),
	'Data source': _x('Data source', 'email editor', 'power-course'),
	'Item name': _x('Item name', 'email editor', 'power-course'),
	Limit: _x('Limit', 'email editor', 'power-course'),
	'Mock quantity': _x('Mock quantity', 'email editor', 'power-course'),
	'At least one condition': _x(
		'At least one condition',
		'email editor',
		'power-course'
	),
	Condition: _x('Condition', 'email editor', 'power-course'),
	Symbol: _x('Symbol', 'email editor', 'power-course'),
	And: _x('And', 'email editor', 'power-course'),
	Or: _x('Or', 'email editor', 'power-course'),
	'Variable path': _x('Variable path', 'email editor', 'power-course'),
	Operator: _x('Operator', 'email editor', 'power-course'),
	Dimension: _x('Dimension', 'email editor', 'power-course'),
	True: _x('True', 'email editor', 'power-course'),
	False: _x('False', 'email editor', 'power-course'),
	'Full Width': _x('Full Width', 'email editor', 'power-course'),
	Extra: _x('Extra', 'email editor', 'power-course'),
	'Column inside a group must have a width in percentage, not in pixel': _x(
		'Column inside a group must have a width in percentage, not in pixel',
		'email editor',
		'power-course'
	),
	top: _x('top', 'email editor', 'power-course'),
	middle: _x('middle', 'email editor', 'power-course'),
	bottom: _x('bottom', 'email editor', 'power-course'),
	'Vertical align': _x('Vertical align', 'email editor', 'power-course'),
	left: _x('left', 'email editor', 'power-course'),
	center: _x('center', 'email editor', 'power-course'),
	right: _x('right', 'email editor', 'power-course'),
	Align: _x('Align', 'email editor', 'power-course'),
	Color: _x('Color', 'email editor', 'power-course'),
	Height: _x('Height', 'email editor', 'power-course'),
	Left: _x('Left', 'email editor', 'power-course'),
	Center: _x('Center', 'email editor', 'power-course'),
	Right: _x('Right', 'email editor', 'power-course'),
	'Text align': _x('Text align', 'email editor', 'power-course'),
	'Container background color': _x(
		'Container background color',
		'email editor',
		'power-course'
	),
	'Letter spacing': _x('Letter spacing', 'email editor', 'power-course'),
	None: _x('None', 'email editor', 'power-course'),
	Overline: _x('Overline', 'email editor', 'power-course'),
	'Line through': _x('Line through', 'email editor', 'power-course'),
	Blink: _x('Blink', 'email editor', 'power-course'),
	Inherit: _x('Inherit', 'email editor', 'power-course'),
	'Text decoration': _x('Text decoration', 'email editor', 'power-course'),
	Opacity: _x('Opacity', 'email editor', 'power-course'),
	uppercase: _x('uppercase', 'email editor', 'power-course'),
	lowercase: _x('lowercase', 'email editor', 'power-course'),
	capitalize: _x('capitalize', 'email editor', 'power-course'),
	'Text transform': _x('Text transform', 'email editor', 'power-course'),
	ltr: _x('ltr', 'email editor', 'power-course'),
	rtl: _x('rtl', 'email editor', 'power-course'),
	Direction: _x('Direction', 'email editor', 'power-course'),
	'Please select': _x('Please select', 'email editor', 'power-course'),
	_self: _x('_self', 'email editor', 'power-course'),
	_blank: _x('_blank', 'email editor', 'power-course'),
	Margin: _x('Margin', 'email editor', 'power-course'),
	Top: _x('Top', 'email editor', 'power-course'),
	Bottom: _x('Bottom', 'email editor', 'power-course'),
	'Font size (px)': _x('Font size (px)', 'email editor', 'power-course'),
	Dashed: _x('Dashed', 'email editor', 'power-course'),
	Dotted: _x('Dotted', 'email editor', 'power-course'),
	Solid: _x('Solid', 'email editor', 'power-course'),
	double: _x('double', 'email editor', 'power-course'),
	ridge: _x('ridge', 'email editor', 'power-course'),
	groove: _x('groove', 'email editor', 'power-course'),
	inset: _x('inset', 'email editor', 'power-course'),
	outset: _x('outset', 'email editor', 'power-course'),
	Style: _x('Style', 'email editor', 'power-course'),
	Normal: _x('Normal', 'email editor', 'power-course'),
	Italic: _x('Italic', 'email editor', 'power-course'),
	'Font style': _x('Font style', 'email editor', 'power-course'),
	Bold: _x('Bold', 'email editor', 'power-course'),
	Html: _x('Html', 'email editor', 'power-course'),
	Save: _x('Save', 'email editor', 'power-course'),
	'Editor Loading...': _x('Editor Loading...', 'email editor', 'power-course'),
	'Html mode': _x('Html mode', 'email editor', 'power-course'),
	Typography: _x('Typography', 'email editor', 'power-course'),
	Setting: _x('Setting', 'email editor', 'power-course'),
	src: _x('src', 'email editor', 'power-course'),
	'Full width on mobile': _x(
		'Full width on mobile',
		'email editor',
		'power-course'
	),
	title: _x('title', 'email editor', 'power-course'),
	alt: _x('alt', 'email editor', 'power-course'),
	'class name': _x('class name', 'email editor', 'power-course'),
	Content: _x('Content', 'email editor', 'power-course'),
	'Inner padding': _x('Inner padding', 'email editor', 'power-course'),
	'Button color': _x('Button color', 'email editor', 'power-course'),
	'Background border radius': _x(
		'Background border radius',
		'email editor',
		'power-course'
	),
	'Icon width': _x('Icon width', 'email editor', 'power-course'),
	'Icon height': _x('Icon height', 'email editor', 'power-course'),
	'Unwrapped icon': _x('Unwrapped icon', 'email editor', 'power-course'),
	'Wrapped icon': _x('Wrapped icon', 'email editor', 'power-course'),
	'Icon position': _x('Icon position', 'email editor', 'power-course'),
	'Icon align': _x('Icon align', 'email editor', 'power-course'),
	hidden: _x('hidden', 'email editor', 'power-course'),
	visible: _x('visible', 'email editor', 'power-course'),
	'Thumbnail width': _x('Thumbnail width', 'email editor', 'power-course'),
	Thumbnails: _x('Thumbnails', 'email editor', 'power-course'),
	Images: _x('Images', 'email editor', 'power-course'),
	Icon: _x('Icon', 'email editor', 'power-course'),
	'Left icon': _x('Left icon', 'email editor', 'power-course'),
	'Right icon': _x('Right icon', 'email editor', 'power-course'),
	'Hovered border': _x('Hovered border', 'email editor', 'power-course'),
	'Selected Border': _x('Selected Border', 'email editor', 'power-course'),
	'Border of the thumbnails': _x(
		'Border of the thumbnails',
		'email editor',
		'power-course'
	),
	'Border radius of the thumbnails': _x(
		'Border radius of the thumbnails',
		'email editor',
		'power-course'
	),
	Url: _x('Url', 'email editor', 'power-course'),
	Title: _x('Title', 'email editor', 'power-course'),
	'Fluid height': _x('Fluid height', 'email editor', 'power-course'),
	'Fixed height': _x('Fixed height', 'email editor', 'power-course'),
	Mode: _x('Mode', 'email editor', 'power-course'),
	'Background width': _x('Background width', 'email editor', 'power-course'),
	'Background height': _x('Background height', 'email editor', 'power-course'),
	'Background position': _x(
		'Background position',
		'email editor',
		'power-course'
	),
	Layout: _x('Layout', 'email editor', 'power-course'),
	'Navbar links': _x('Navbar links', 'email editor', 'power-course'),
	Links: _x('Links', 'email editor', 'power-course'),
	vertical: _x('vertical', 'email editor', 'power-course'),
	horizontal: _x('horizontal', 'email editor', 'power-course'),
	'Social item': _x('Social item', 'email editor', 'power-course'),
	'Icon padding': _x('Icon padding', 'email editor', 'power-course'),
	'Text padding': _x('Text padding', 'email editor', 'power-course'),
	Edit: _x('Edit', 'email editor', 'power-course'),
	Decoration: _x('Decoration', 'email editor', 'power-course'),
	'No matching components': _x(
		'No matching components',
		'email editor',
		'power-course'
	),
	'Merge tag': _x('Merge tag', 'email editor', 'power-course'),
	'Select parent block': _x(
		'Select parent block',
		'email editor',
		'power-course'
	),
	Copy: _x('Copy', 'email editor', 'power-course'),
	'Add to collection': _x('Add to collection', 'email editor', 'power-course'),
	Delete: _x('Delete', 'email editor', 'power-course'),
	Unlink: _x('Unlink', 'email editor', 'power-course'),
	Strikethrough: _x('Strikethrough', 'email editor', 'power-course'),
	'Font size': _x('Font size', 'email editor', 'power-course'),
	'No selectionRange': _x('No selectionRange', 'email editor', 'power-course'),
	'Not commonAncestorContainer': _x(
		'Not commonAncestorContainer',
		'email editor',
		'power-course'
	),
	'Align left': _x('Align left', 'email editor', 'power-course'),
	'Align center': _x('Align center', 'email editor', 'power-course'),
	'Align right': _x('Align right', 'email editor', 'power-course'),
	Orderlist: _x('Orderlist', 'email editor', 'power-course'),
	Unorderlist: _x('Unorderlist', 'email editor', 'power-course'),
	Line: _x('Line', 'email editor', 'power-course'),
	'Remove format': _x('Remove format', 'email editor', 'power-course'),
	'Title required!': _x('Title required!', 'email editor', 'power-course'),
	Description: _x('Description', 'email editor', 'power-course'),
	Thumbnail: _x('Thumbnail', 'email editor', 'power-course'),
	'Thumbnail required!': _x(
		'Thumbnail required!',
		'email editor',
		'power-course'
	),
	'Move up': _x('Move up', 'email editor', 'power-course'),
	'Move down': _x('Move down', 'email editor', 'power-course'),
	'This block allows you to display text in your email': _x(
		'This block allows you to display text in your email',
		'email editor',
		'power-course'
	),
	"Displays a responsive image in your email. It is similar to the HTML '&lt;img/&gt;' tag. Note that if no width is provided, the image will use the parent column width.":
		_x(
			"Displays a responsive image in your email. It is similar to the HTML '&lt;img/&gt;' tag. Note that if no width is provided, the image will use the parent column width.",
			'email editor',
			'power-course'
		),
	'Displays a customizable button.': _x(
		'Displays a customizable button.',
		'email editor',
		'power-course'
	),
	"This block displays a hero image. It behaves like an 'section' with a single 'column'.":
		_x(
			"This block displays a hero image. It behaves like an 'section' with a single 'column'.",
			'email editor',
			'power-course'
		),
	'Displays a menu for navigation with an optional hamburger mode for mobile devices.':
		_x(
			'Displays a menu for navigation with an optional hamburger mode for mobile devices.',
			'email editor',
			'power-course'
		),
	'Displays a blank space.': _x(
		'Displays a blank space.',
		'email editor',
		'power-course'
	),
	'Displays a horizontal divider that can be customized like a HTML border.':
		_x(
			'Displays a horizontal divider that can be customized like a HTML border.',
			'email editor',
			'power-course'
		),
	'Accordion is an interactive component to stack content in tabs, so the information is collapsed and only the titles are visible. Readers can interact by clicking on the tabs to reveal the content, providing a great experience on mobile devices where space is scarce.':
		_x(
			'Accordion is an interactive component to stack content in tabs, so the information is collapsed and only the titles are visible. Readers can interact by clicking on the tabs to reveal the content, providing a great experience on mobile devices where space is scarce.',
			'email editor',
			'power-course'
		),
	"This block displays a gallery of images or 'carousel'. Readers can interact by hovering and clicking on thumbnails depending on the email client they use.":
		_x(
			"This block displays a gallery of images or 'carousel'. Readers can interact by hovering and clicking on thumbnails depending on the email client they use.",
			'email editor',
			'power-course'
		),
	'Displays calls-to-action for various social networks with their associated logo.':
		_x(
			'Displays calls-to-action for various social networks with their associated logo.',
			'email editor',
			'power-course'
		),
	'Wrapper enables to wrap multiple sections together. It"s especially useful to achieve nested layouts with shared border or background images across sections.':
		_x(
			'Wrapper enables to wrap multiple sections together. It"s especially useful to achieve nested layouts with shared border or background images across sections.',
			'email editor',
			'power-course'
		),
	'Sections are intended to be used as rows within your email. They will be used to structure the layout.':
		_x(
			'Sections are intended to be used as rows within your email. They will be used to structure the layout.',
			'email editor',
			'power-course'
		),
	'Sections cannot nest in sections. Columns can nest in sections; all content must be in a column.':
		_x(
			'Sections cannot nest in sections. Columns can nest in sections; all content must be in a column.',
			'email editor',
			'power-course'
		),
	'Group allows you to prevent columns from stacking on mobile. To do so, wrap the columns inside a group block, so they"ll stay side by side on mobile.':
		_x(
			'Group allows you to prevent columns from stacking on mobile. To do so, wrap the columns inside a group block, so they"ll stay side by side on mobile.',
			'email editor',
			'power-course'
		),
	'Invalid content': _x('Invalid content', 'email editor', 'power-course'),
	'Json source': _x('Json source', 'email editor', 'power-course'),
	'MJML source': _x('MJML source', 'email editor', 'power-course'),
	'Insert before': _x('Insert before', 'email editor', 'power-course'),
	'Insert after': _x('Insert after', 'email editor', 'power-course'),
	'Drag here': _x('Drag here', 'email editor', 'power-course'),
	'Drag to': _x('Drag to', 'email editor', 'power-course'),
	'Default value': _x('Default value', 'email editor', 'power-course'),
	'If a personalized text value isn"t available, then a default value is shown.':
		_x(
			'If a personalized text value isn"t available, then a default value is shown.',
			'email editor',
			'power-course'
		),
	Configuration: _x('Configuration', 'email editor', 'power-course'),
	'Source code': _x('Source code', 'email editor', 'power-course'),
	Block: _x('Block', 'email editor', 'power-course'),
	Layer: _x('Layer', 'email editor', 'power-course'),
	'2 columns': _x('2 columns', 'email editor', 'power-course'),
	'3 columns': _x('3 columns', 'email editor', 'power-course'),
	'4 columns': _x('4 columns', 'email editor', 'power-course'),
})
