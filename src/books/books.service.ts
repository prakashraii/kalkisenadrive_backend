import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PaginationQueryDto, paginateMeta, skipTake } from '../common/dto/pagination.dto';
import { dateRange, padId } from '../common/ids';
import { PaymentsService } from '../payments/payments.service';
import { PrismaService } from '../prisma/prisma.service';
import { BookChapterDto, CreateBookOrderDto, UpdateBookOrderDto, UpsertBookDto } from './dto/book.dto';

const bookInclude = {
  chapters: { orderBy: [{ sortOrder: 'asc' as const }, { chapterNo: 'asc' as const }] },
  reviews: {
    orderBy: { createdAt: 'desc' as const },
    include: { user: { select: { id: true, name: true, avatarUrl: true } } },
  },
};

type BookReviewWithUser = {
  id: string;
  bookId: string;
  userId: string;
  reviewerName: string;
  rating: number;
  comment: string | null;
  createdAt: Date;
  user?: { id: string; name: string; avatarUrl: string | null } | null;
};

type BookReviewClient = {
  upsert: (args: {
    where: { bookId_userId: { bookId: string; userId: string } };
    create: {
      bookId: string;
      userId: string;
      reviewerName: string;
      rating: number;
      comment?: string;
    };
    update: {
      rating: number;
      reviewerName: string;
      comment?: string;
    };
  }) => Promise<unknown>;
  aggregate: (args: {
    where: { bookId: string };
    _avg: { rating: true };
  }) => Promise<{ _avg: { rating: number | null } }>;
};

function bookReviewClient(tx: object): BookReviewClient {
  return (tx as { bookReview: BookReviewClient }).bookReview;
}

@Injectable()
export class BooksService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly payments: PaymentsService,
  ) {}

  async listBooks(query: PaginationQueryDto, userId?: string) {
    const { page, limit, skip } = skipTake(query);
    const where: Prisma.BookWhereInput = { deletedAt: null };
    if (query.search) {
      where.OR = [
        { title: { contains: query.search, mode: 'insensitive' } },
        { author: { contains: query.search, mode: 'insensitive' } },
      ];
    }
    if (query.status) where.status = query.status as never;
    const [total, rows] = await this.prisma.$transaction([
      this.prisma.book.count({ where }),
      this.prisma.book.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: bookInclude,
      }),
    ]);
    return {
      data: rows.map((b, i) => ({ sn: skip + i + 1, ...this.withBookExtras(b, userId) })),
      meta: paginateMeta(total, page, limit),
    };
  }

  async getBook(id: string, userId?: string) {
    const book = await this.prisma.book.findFirst({
      where: { id, deletedAt: null },
      include: bookInclude,
    });
    if (!book) throw new NotFoundException('Book not found');
    return this.withBookExtras(book, userId);
  }

  createBook(dto: UpsertBookDto) {
    const { chapters, ...rest } = dto;
    const status = rest.stock === 0 ? 'OUT_OF_STOCK' : (rest.status ?? 'AVAILABLE');
    return this.prisma.book.create({
      data: {
        ...rest,
        status,
        chapters: chapters?.length ? { create: this.chapterCreates(chapters) } : undefined,
      },
      include: bookInclude,
    }).then((book) => this.withBookExtras(book));
  }

  async updateBook(id: string, dto: UpsertBookDto) {
    await this.getBook(id);
    const { chapters, ...rest } = dto;
    const status = rest.stock === 0 ? 'OUT_OF_STOCK' : rest.status;
    const book = await this.prisma.$transaction(async (tx) => {
      if (chapters) {
        await tx.bookChapter.deleteMany({ where: { bookId: id } });
        if (chapters.length) {
          await tx.bookChapter.createMany({
            data: this.chapterCreates(chapters).map((c) => ({ ...c, bookId: id })),
          });
        }
      }
      return tx.book.update({
        where: { id },
        data: { ...rest, status },
        include: bookInclude,
      });
    });
    return this.withBookExtras(book);
  }

  async removeBook(id: string) {
    await this.getBook(id);
    await this.prisma.book.update({ where: { id }, data: { deletedAt: new Date(), status: 'INACTIVE' } });
    return { success: true };
  }

  async listOrders(query: PaginationQueryDto & { region?: string }) {
    const { page, limit, skip } = skipTake(query);
    const where: Prisma.BookOrderWhereInput = {};
    if (query.status) where.status = query.status as never;
    if (query.region) where.region = query.region as never;
    if (query.country) where.countryCode = query.country;
    const createdAt = dateRange(query.from, query.to);
    if (createdAt) where.createdAt = createdAt;
    if (query.search) {
      where.OR = [
        { publicId: { contains: query.search, mode: 'insensitive' } },
        { user: { name: { contains: query.search, mode: 'insensitive' } } },
        { items: { some: { titleSnapshot: { contains: query.search, mode: 'insensitive' } } } },
      ];
    }
    const [total, rows] = await this.prisma.$transaction([
      this.prisma.bookOrder.count({ where }),
      this.prisma.bookOrder.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: { user: true, payment: true, items: true },
      }),
    ]);
    return {
      data: rows.map((o, i) => ({ sn: skip + i + 1, ...this.toOrderRow(o) })),
      meta: paginateMeta(total, page, limit),
    };
  }

  async getOrder(id: string) {
    const order = await this.prisma.bookOrder.findUnique({
      where: { id },
      include: { user: true, payment: true, items: true },
    });
    if (!order) throw new NotFoundException('Order not found');
    return this.toOrderRow(order);
  }

  async createOrder(dto: CreateBookOrderDto) {
    const book = await this.getBook(dto.bookId);
    if (book.type === 'PHYSICAL' && book.stock < dto.qty) {
      throw new BadRequestException('Insufficient stock');
    }
    const amountCents = book.priceCents * dto.qty;
    const order = await this.prisma.$transaction(async (tx) => {
      const count = await tx.bookOrder.count();
      const payment = await this.payments.record(tx, {
        userId: dto.userId,
        amountCents,
        method: dto.method,
        purpose: 'BOOK_ORDER',
      });
      const created = await tx.bookOrder.create({
        data: {
          publicId: padId('BO', 1001 + count),
          userId: dto.userId,
          paymentId: payment.id,
          region: dto.region,
          city: dto.city,
          countryCode: dto.countryCode ?? 'NP',
          status: 'PENDING',
          items: {
            create: {
              bookId: book.id,
              titleSnapshot: book.title,
              qty: dto.qty,
              unitPriceCents: book.priceCents,
            },
          },
        },
        include: { items: true, payment: true, user: true },
      });
      await this.payments.fulfillIfApproved(tx, payment);
      return tx.bookOrder.findUniqueOrThrow({
        where: { id: created.id },
        include: { items: true, payment: true, user: true },
      });
    });
    return this.payments.withCheckout(order);
  }

  async rateBook(userId: string, bookId: string, dto: { rating: number; comment?: string }) {
    const book = await this.prisma.book.findFirst({
      where: { id: bookId, deletedAt: null },
    });
    if (!book) throw new NotFoundException('Book not found');
    const user = await this.prisma.appUser.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');

    await this.prisma.$transaction(async (tx) => {
      const bookReview = bookReviewClient(tx);
      await bookReview.upsert({
        where: { bookId_userId: { bookId, userId } },
        create: {
          bookId,
          userId,
          reviewerName: user.name,
          rating: dto.rating,
          comment: dto.comment,
        },
        update: {
          rating: dto.rating,
          reviewerName: user.name,
          ...(dto.comment !== undefined ? { comment: dto.comment } : {}),
        },
      });
      const agg = await bookReview.aggregate({
        where: { bookId },
        _avg: { rating: true },
      });
      await tx.book.update({
        where: { id: bookId },
        data: { rating: Math.round((agg._avg.rating ?? 0) * 10) / 10 },
      });
    });

    return this.getBook(bookId, userId);
  }

  async updateOrder(id: string, dto: UpdateBookOrderDto) {
    const order = await this.prisma.bookOrder.findUnique({
      where: { id },
      include: { items: true, payment: true },
    });
    if (!order) throw new NotFoundException('Order not found');
    if (dto.status === 'APPROVED' && order.payment.status === 'PENDING') {
      await this.payments.fulfill(order.paymentId);
      return this.prisma.bookOrder.findUniqueOrThrow({ where: { id } });
    }
    if (dto.status === 'CANCELLED' && order.payment.status === 'PENDING') {
      await this.payments.reject(order.paymentId);
      return this.prisma.bookOrder.findUniqueOrThrow({ where: { id } });
    }
    return this.prisma.bookOrder.update({ where: { id }, data: { status: dto.status } });
  }

  private toOrderRow(o: {
    id: string
    publicId: string
    region: string
    city: string | null
    countryCode: string
    status: string
    userId: string
    membershipGrantedAt: Date | null
    createdAt: Date
    user: { name: string; memberCode: string; email: string | null; phone: string | null }
    payment: { publicId: string; amountCents: number; method: string; status: string }
    items: { titleSnapshot: string; qty: number }[]
  }) {
    return {
      id: o.id,
      publicId: o.publicId,
      region: o.region,
      city: o.city,
      countryCode: o.countryCode,
      status: o.status,
      userId: o.userId,
      userName: o.user.name,
      memberId: o.user.memberCode,
      email: o.user.email,
      phone: o.user.phone,
      transId: o.payment.publicId,
      amountCents: o.payment.amountCents,
      method: o.payment.method,
      paymentStatus: o.payment.status,
      membershipGrantedAt: o.membershipGrantedAt,
      items: o.items,
      createdAt: o.createdAt,
    };
  }

  private chapterCreates(chapters: BookChapterDto[]) {
    return chapters.map((c, i) => ({
      chapterNo: c.chapterNo,
      title: c.title,
      content: c.content,
      contentUrl: c.contentUrl,
      language: c.language ?? 'en',
      sortOrder: c.sortOrder ?? i,
    }));
  }

  private withBookExtras<T extends { rating?: number; reviews?: BookReviewWithUser[] }>(
    book: T,
    userId?: string,
  ) {
    const reviews: BookReviewWithUser[] = book.reviews ?? [];
    const ratingAvg = reviews.length
      ? Math.round((reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length) * 10) / 10
      : (book.rating ?? 0);
    const mappedReviews = reviews.map((r) => ({
      id: r.id,
      bookId: r.bookId,
      userId: r.userId,
      reviewerName: r.user?.name ?? r.reviewerName,
      reviewerAvatarUrl: r.user?.avatarUrl ?? null,
      rating: r.rating,
      comment: r.comment,
      createdAt: r.createdAt,
    }));
    const myReview = userId ? mappedReviews.find((r) => r.userId === userId) ?? null : undefined;
    return {
      ...book,
      reviews: mappedReviews,
      membershipBonus: '2 year membership free',
      reviewCount: reviews.length,
      ratingAvg,
      ...(userId !== undefined ? { myReview, myRating: myReview?.rating ?? null } : {}),
    };
  }
}
